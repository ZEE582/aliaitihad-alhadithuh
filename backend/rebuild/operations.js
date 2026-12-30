'use strict';

const { Op } = require('sequelize');
const academics = require('./academics');
const { policy, requireOffice, requireAdmin, office } = require('./policy');
const { requireValue: check, requiredText, dateOnly, stamps, today } = require('./validation');

function operations(db, options = {}) {
  const m = db.models, access = policy(db), academic = academics(db);
  const currentDay = options.today || today;
  const contains = (day, start, end) => day >= start && (!end || day < end);
  async function subject(data, actor) {
    requireOffice(actor);
    return db.write(async (transaction) => {
      const row = await m.subjects.create({
        subjectName: requiredText(data.subjectName, 'subjectName', 100),
        level: requiredText(data.level, 'level', 40),
        semester: requiredText(data.semester, 'semester', 40), ...stamps()
      }, { transaction });
      for (const teacher of await m.teachers.findAll({ where: { status: 'Active' }, transaction })) {
        await m.teacher_subjects.create({ teacherId: teacher.personId, subjectName: row.subjectName,
          level: row.level, semester: row.semester }, { transaction });
      }
      await academic.audit(actor, 'create', 'subject', `${row.subjectName}:${row.level}:${row.semester}`, ['key'], transaction);
      return row;
    });
  }
  async function schedule(data, actor, sessionId) {
    requireOffice(actor);
    check(Number.isInteger(data.weekday) && data.weekday >= 0 && data.weekday <= 6,
      'weekday', 'weekday must be 0–6');
    check(Number.isInteger(data.startMinute) && Number.isInteger(data.endMinute) &&
      data.startMinute >= 0 && data.endMinute <= 1440 && data.endMinute > data.startMinute,
    'period', 'Invalid start/end time');
    return db.write(async (transaction) => {
      const c = await m.classes.findByPk(data.classId, { transaction });
      const teacher = await m.teachers.findByPk(data.teacherId, { transaction });
      check(c?.status === 'Active' && teacher?.status === 'Active', 'schedule_target', 'Active class and teacher required');
      check(Number(data.academicYearId) === c.academicYearId, 'year_mismatch', 'Class year mismatch');
      check(data.subjectLevel === c.level, 'level_mismatch', 'Subject level must match class level');
      const term = await m.academic_terms.findOne({ where: { academicYearId: c.academicYearId, semester: data.semester }, transaction });
      check(term?.status === 'Active' && term.endDate >= currentDay(), 'term', 'An editable academic term is required');
      const material = await m.subjects.findOne({ where: { subjectName: data.subjectName,
        level: data.subjectLevel, semester: data.semester, status: 'Active' }, transaction });
      check(material, 'subject', 'Subject does not exist for level and semester');
      check(await m.teacher_subjects.findOne({ where: { teacherId: teacher.personId,
        subjectName: material.subjectName, level: material.level, semester: material.semester }, transaction }),
      'teacher_subject', 'Teacher is not assigned to this subject');
      const conflicts = await m.class_sessions.findAll({ where: {
        academicYearId: c.academicYearId, semester: data.semester, weekday: data.weekday, status: 'Active',
        ...(sessionId ? { sessionId: { [Op.ne]: sessionId } } : {}),
        [Op.or]: [{ classId: c.classId }, { teacherId: teacher.personId }],
        startMinute: { [Op.lt]: data.endMinute }, endMinute: { [Op.gt]: data.startMinute }
      }, transaction });
      check(!conflicts.length, 'session_conflict', 'Class or teacher has an overlapping weekly session', 409);
      const payload = { classId: c.classId, teacherId: teacher.personId, academicYearId: c.academicYearId,
        subjectName: material.subjectName, subjectLevel: material.level, semester: material.semester,
        weekday: data.weekday, startMinute: data.startMinute, endMinute: data.endMinute,
        room: data.room || null, updatedAt: new Date(), status: 'Active',
        activeClassId: c.classId, activeTeacherId: teacher.personId };
      let row;
      if (sessionId) {
        row = await m.class_sessions.findByPk(sessionId, { transaction });
        check(row, 'not_found', 'Session not found', 404);
        check(row.academicYearId === c.academicYearId && row.semester === data.semester,
          'historical_schedule', 'Create a new session for a different year or semester');
        await row.update(payload, { transaction });
      } else row = await m.class_sessions.create({ ...payload, ...stamps() }, { transaction });
      await academic.audit(actor, sessionId ? 'update' : 'create', 'session', row.sessionId, Object.keys(payload), transaction);
      return row;
    });
  }
  function attendanceValues(data) {
    check(['Present', 'Absent'].includes(data.status), 'attendance_status', 'Only Present/Absent are supported');
    if (data.status === 'Present') {
      check(data.isExcused !== true && !data.excuse, 'present_excuse', 'Present cannot carry an absence excuse');
      return { status: 'Present', isExcused: false, excuse: null };
    }
    check(typeof data.isExcused === 'boolean', 'excuse_required', 'Absent requires explicit isExcused');
    return { status: 'Absent', isExcused: data.isExcused,
      excuse: data.isExcused ? requiredText(data.excuse, 'excuse', 2000) : (data.excuse || null) };
  }
  async function warningRecipients(childId, classId, day, transaction) {
    const links = await m.guardian_children.findAll({ where: { childId, status: 'Active' },
      order: [['guardianId', 'ASC']], transaction });
    const ranked = [...links].sort((a, b) => Number(['Father', 'أب'].includes(b.relationType)) -
      Number(['Father', 'أب'].includes(a.relationType)));
    let parent = null;
    for (const link of ranked) {
      const g = await m.guardians.findByPk(link.guardianId, { transaction });
      const u = await m.users.findOne({ where: { personId: link.guardianId, status: 'Active' }, transaction });
      const p = await m.persons.findByPk(link.guardianId, { transaction });
      if (g?.status === 'Active' && p?.status === 'Active' && u &&
          await m.user_roles.findOne({ where: { userId: u.userId, role: 'parent', status: 'Active' }, transaction })) {
        parent = u.userId; break;
      }
    }
    const assignment = await m.homeroom_assignments.findOne({ where: { classId,
      assignedFrom: { [Op.lte]: day }, [Op.or]: [{ assignedUntil: null }, { assignedUntil: { [Op.gt]: day } }] }, transaction });
    let teacherUserId = null;
    if (assignment) {
      const tProfile = await m.teachers.findByPk(assignment.teacherId, { transaction });
      const tPerson = await m.persons.findByPk(assignment.teacherId, { transaction });
      const tUser = await m.users.findOne({ where: { personId: assignment.teacherId, status: 'Active' }, transaction });
      const tRole = tUser && await m.user_roles.findOne({ where: { userId: tUser.userId, role: 'teacher', status: 'Active' }, transaction });
      if (tProfile?.status === 'Active' && tPerson?.status === 'Active' && tUser && tRole) teacherUserId = tUser.userId;
    }
    return [...new Set([parent, teacherUserId].filter(Boolean))];
  }
  async function reconcileWarnings(childId, transaction) {
    const enrollments = await m.enrollments.findAll({ where: { childId }, transaction });
    const calendars = await m.academic_calendar.findAll({ where: {
      academicYearId: { [Op.in]: [...new Set(enrollments.map((e) => e.academicYearId))] },
      calendarDate: { [Op.lte]: currentDay() }, isSchoolDay: true
    }, order: [['calendarDate', 'ASC']], transaction });
    const records = await m.child_attendance.findAll({ where: { childId }, transaction });
    const byDate = new Map(records.map((r) => [r.attendanceDate, r]));
    const days = [...new Set(calendars.filter((d) => enrollments.some((e) =>
      e.academicYearId === d.academicYearId && contains(d.calendarDate, e.enrollmentDate, e.endedAt)
    )).map((d) => d.calendarDate))];
    const series = [];
    let streak = [];
    for (const day of days) {
      if (byDate.get(day)?.status === 'Absent') streak.push(day);
      else { if (streak.length >= 4) series.push(streak); streak = []; }
    }
    if (streak.length >= 4) series.push(streak);
    const previous = await m.absence_warnings.findAll({ where: { childId }, transaction });
    const retained = new Set();
    for (const segment of series) {
      // Corrections may merge/split series. Reuse a warning whose issued fourth
      // day remains in the confirmed series, rather than sending it twice.
      let warning = previous.find((w) => !retained.has(w.warningId) &&
        (w.streakStartDate === segment[0] || segment.includes(w.fourthAbsenceDate)));
      if (warning) {
        retained.add(warning.warningId);
        await warning.update({ cancelledAt: null }, { transaction });
        continue;
      }
      warning = await m.absence_warnings.create({ childId, streakStartDate: segment[0],
        fourthAbsenceDate: segment[3], issuedAt: new Date() }, { transaction });
      retained.add(warning.warningId);
      const record = byDate.get(segment[3]);
      const enrollment = enrollments.find((e) => e.enrollmentId === record.enrollmentId);
      for (const recipientUserId of await warningRecipients(childId, enrollment.classId, segment[3], transaction)) {
        await m.notifications.create({ recipientUserId, warningId: warning.warningId, type: 'absence_warning',
          title: 'إنذار غياب أربعة أيام دوام متتالية',
          body: 'تم تأكيد غياب الطفل أربعة أيام دوام متتالية. يرجى متابعة سجل الحضور.',
          targetType: 'child', targetId: String(childId), createdAt: new Date() }, { transaction });
      }
    }
    for (const warning of previous) if (!retained.has(warning.warningId) && !warning.cancelledAt) {
      await warning.update({ cancelledAt: new Date() }, { transaction });
    }
  }
  async function attendance(data, actor, isTeacher = false) {
    const attendanceDate = dateOnly(data.attendanceDate);
    check(attendanceDate <= currentDay(), 'future_date', 'Future attendance is not permitted');
    const values = attendanceValues(data);
    if (isTeacher) requireAdmin(actor);
    else check(office(actor) || actor.activeRole === 'teacher', 'forbidden', 'Attendance write denied', 403);
    return db.write(async (transaction) => {
      let enrollment;
      if (isTeacher) {
        const teacher = await m.teachers.findByPk(data.teacherId, { transaction });
        check(teacher?.status === 'Active', 'not_found', 'Active teacher required', 404);
        let yearId = data.academicYearId ? Number(data.academicYearId) : null;
        if (!yearId) {
          const years = await m.academic_years.findAll({ where: { status: 'Active',
            startDate: { [Op.lte]: attendanceDate }, endDate: { [Op.gte]: attendanceDate } }, transaction });
          check(years.length === 1, 'academic_year_required', 'Specify academicYearId for teacher attendance');
          yearId = years[0].academicYearId;
        }
        const year = await m.academic_years.findByPk(yearId, { transaction });
        check(year?.status === 'Active' && attendanceDate >= year.startDate && attendanceDate <= year.endDate,
          'academic_year_required', 'Valid active academic year is required');
        const schoolDay = await m.academic_calendar.findOne({ where: {
          academicYearId: yearId, calendarDate: attendanceDate, isSchoolDay: true }, transaction });
        check(schoolDay, 'not_school_day', 'No school day configured for date');
      } else {
        const all = await m.enrollments.findAll({ where: { childId: data.childId }, transaction });
        enrollment = all.find((e) => contains(attendanceDate, e.enrollmentDate, e.endedAt));
        check(enrollment, 'not_enrolled', 'Child has no enrollment on this date');
        const day = await m.academic_calendar.findOne({ where: {
          academicYearId: enrollment.academicYearId, calendarDate: attendanceDate, isSchoolDay: true
        }, transaction });
        check(day, 'not_school_day', 'Attendance is accepted only on configured school days');
        if (actor.activeRole === 'teacher') check((await access.classIds(actor, transaction, true, attendanceDate)).includes(enrollment.classId),
          'forbidden', 'Only the homeroom teacher may record child attendance', 403);
      }
      const model = isTeacher ? m.teacher_attendance : m.child_attendance;
      const key = isTeacher ? { teacherId: Number(data.teacherId), attendanceDate } : { childId: Number(data.childId), attendanceDate };
      const old = await model.findOne({ where: key, transaction });
      const payload = { ...key, ...values, recordedByUserId: actor.userId, updatedAt: new Date(),
        ...(!isTeacher ? { enrollmentId: enrollment.enrollmentId } : {}) };
      const row = old ? await old.update(payload, { transaction }) : await model.create({ ...stamps(), ...payload }, { transaction });
      await academic.audit(actor, old ? 'update' : 'create', isTeacher ? 'teacherAttendance' : 'childAttendance',
        `${isTeacher ? data.teacherId : data.childId}:${attendanceDate}`, ['status', 'isExcused', 'excuse'], transaction);
      if (!isTeacher) await reconcileWarnings(Number(data.childId), transaction);
      return row;
    });
  }
  async function receiverAccess(receiverId, childId, transaction) {
    const u = await m.users.findByPk(receiverId, { transaction });
    check(u?.status === 'Active', 'receiver', 'Active recipient required');
    if (!childId) return u;
    const roles = await m.user_roles.findAll({ where: { userId: u.userId, status: 'Active' }, transaction });
    for (const role of roles) {
      const actor = { userId: u.userId, personId: u.personId, activeRole: role.role };
      if ((await access.childIds(actor, transaction)).includes(Number(childId))) return u;
    }
    check(false, 'receiver_scope', 'Recipient cannot access this child', 403);
  }
  async function communicate(data, actor, note = false) {
    const body = requiredText(note ? data.noteText : data.text, 'text', 10000);
    const childId = data.childId ? Number(data.childId) : null;
    check(!note || childId, 'child_required', 'Notes require a child');
    return db.write(async (transaction) => {
      if (childId) await access.child(actor, childId, transaction);
      let receiverUserId = data.receiverUserId ? Number(data.receiverUserId) : null;
      if (!receiverUserId && childId) {
        const enrollment = await m.enrollments.findOne({ where: { childId, status: 'Active' }, transaction });
        if (actor.activeRole === 'parent') {
          const assignment = enrollment && await m.homeroom_assignments.findOne({
            where: { classId: enrollment.classId, assignedFrom: { [Op.lte]: currentDay() },
              [Op.or]: [{ assignedUntil: null }, { assignedUntil: { [Op.gt]: currentDay() } }] },
            order: [['assignedFrom', 'DESC']], transaction
          });
          const teacherUser = assignment && await m.users.findOne({ where: {
            personId: assignment.teacherId, status: 'Active' }, transaction });
          receiverUserId = teacherUser?.userId || null;
        } else {
          const links = await m.guardian_children.findAll({ where: { childId, status: 'Active' }, transaction });
          const ranked = links.sort((a, b) => Number(b.relationType === 'Father') - Number(a.relationType === 'Father'));
          for (const link of ranked) {
            const guardianUser = await m.users.findOne({ where: { personId: link.guardianId, status: 'Active' }, transaction });
            if (guardianUser) { receiverUserId = guardianUser.userId; break; }
          }
        }
        check(receiverUserId, 'receiver_required', 'No authorized recipient is available for this child');
      }
      const receiver = await receiverAccess(receiverUserId, childId, transaction);
      if (!childId) {
        // Private general correspondence (without a child context) requires an
        // administrative participant; it is not an open directory messaging channel.
        const receiverRoles = await m.user_roles.findAll({ where: { userId: receiver.userId, status: 'Active' }, transaction });
        check(office(actor) || receiverRoles.some((r) => ['admin', 'secretary'].includes(r.role)),
          'general_message_scope', 'General messages require an administrative participant');
      }
      if (data.replyToMessageId) {
        check(!note, 'invalid_reply', 'Notes do not have reply references');
        const reply = await m.messages.findByPk(data.replyToMessageId, { transaction });
        await access.privateRecord(actor, reply, transaction);
        check(reply.childId === childId &&
          [reply.senderUserId, reply.receiverUserId].sort().join(':') === [actor.userId, receiver.userId].sort().join(':'),
        'reply_context', 'Reply must retain the same participants and child context', 403);
      }
      const row = note ? await m.notes.create({ childId, senderUserId: actor.userId,
        receiverUserId: receiver.userId, noteText: body, noteCategory: requiredText(data.noteCategory, 'noteCategory', 50),
        noteDate: new Date(), ...stamps() }, { transaction }) :
        await m.messages.create({ childId, senderUserId: actor.userId, receiverUserId: receiver.userId,
          replyToMessageId: data.replyToMessageId || null, text: body, subject: data.subject || null,
          messageTime: new Date(), ...stamps() }, { transaction });
      await m.notifications.create({ recipientUserId: receiver.userId, type: note ? 'note' : 'message',
        title: note ? 'ملاحظة جديدة' : 'رسالة جديدة', body: 'لديك مراسلة جديدة خاصة بحسابك.',
        targetType: note ? 'note' : 'message', targetId: String(note ? row.noteId : row.messageId),
        createdAt: new Date() }, { transaction });
      return row;
    });
  }
  async function conversations(actor, note = false) {
    const rows = await (note ? m.notes : m.messages).findAll({ where: {
      [Op.or]: [{ senderUserId: actor.userId }, { receiverUserId: actor.userId }]
    }, order: [[note ? 'noteDate' : 'messageTime', 'ASC']] });
    const ids = new Set(await access.childIds(actor));
    return rows.filter((r) => !r.childId || ids.has(r.childId));
  }
  async function enrichConversations(actor, note = false) {
    const rows = await conversations(actor, note);
    const userIds = [...new Set(rows.flatMap((r) => [r.senderUserId, r.receiverUserId]))];
    const childPersonIds = [...new Set(rows.map((r) => r.childId).filter(Boolean))];
    const users = await m.users.findAll({ where: { userId: { [Op.in]: userIds } } });
    const personIds = [...new Set([...users.map((u) => u.personId), ...childPersonIds])];
    const persons = new Map((await m.persons.findAll({ where: { personId: { [Op.in]: personIds } } }))
      .map((p) => [p.personId, p]));
    const fullName = (personId) => {
      const p = persons.get(personId);
      return p ? [p.firstName, p.secondName, p.thirdName, p.lastName].filter(Boolean).join(' ') : '';
    };
    const byUser = new Map(users.map((u) => [u.userId, fullName(u.personId)]));
    return rows.map((r) => ({
      ...r.toJSON(), senderName: byUser.get(r.senderUserId) || '',
      receiverName: byUser.get(r.receiverUserId) || '', childName: r.childId ? fullName(r.childId) : ''
    }));
  }
  async function notifications(actor) {
    const setting = await m.settings.findByPk('notifications.inApp');
    if (setting && setting.value === 'false') return [];
    const rows = await m.notifications.findAll({ where: { recipientUserId: actor.userId }, order: [['createdAt', 'DESC']] });
    const result = [];
    for (const row of rows) {
      let link = null;
      if (row.warningId) {
        const warning = await m.absence_warnings.findByPk(row.warningId);
        if (!warning || warning.cancelledAt || !(await access.childIds(actor)).includes(warning.childId)) continue;
        link = 'attendance';
      }
      if (row.targetType === 'child') {
        if (!(await access.childIds(actor)).includes(Number(row.targetId))) continue;
        link = 'children';
      }
      if (['message', 'note'].includes(row.targetType)) {
        const target = await m[row.targetType === 'message' ? 'messages' : 'notes'].findByPk(row.targetId);
        try { await access.privateRecord(actor, target); } catch { continue; }
        link = row.targetType === 'note' ? 'notes' : (target.childId ? 'messages' : 'admin-messages');
      }
      if (row.targetType === 'registration') link = 'registration-requests';
      result.push({ ...row.toJSON(), link });
    }
    return result;
  }
  return { subject, schedule, attendance, reconcileWarnings, communicate, conversations,
    enrichConversations, notifications };
}
module.exports = operations;
