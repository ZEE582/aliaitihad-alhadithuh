const express = require('express');
const { Op, fn, col, literal, where: sqlWhere } = require('sequelize');
const {
  Child,
  Teacher,
  Section,
  ClassRoom,
  Subject,
  classSession,
  Attendance,
  TeacherAttendance,
  RegistrationRequest,
  Note,
  Message,
  Report,
  User
} = require('../models');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

const PROJECT_TIMEZONE = process.env.PROJECT_TIMEZONE || 'Asia/Hebron';

function projectToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PROJECT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function num(value) {
  return Number(value) || 0;
}

function statusMap(rows) {
  const out = { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
  for (const row of rows) {
    const key = String(row.Status || '').toLowerCase();
    const count = num(row.count);
    if (out[key] !== undefined) out[key] = count;
    out.total += count;
  }
  return out;
}

// One attendance row is kept per child and day (admin record wins over teacher).
const EFFECTIVE_ATTENDANCE_ID = literal(`(
  SELECT a2.AttendanceID FROM Attendances a2
   WHERE a2.child_PersonID = \`Attendance\`.\`child_PersonID\`
     AND DATE(a2.AttendanceDate) = DATE(\`Attendance\`.\`AttendanceDate\`)
   ORDER BY (a2.recordedByRole = 'admin') DESC, a2.AttendanceID DESC
   LIMIT 1
)`);

router.get('/stats', auth, authorize('admin', 'secretary'), async (req, res, next) => {
  try {
    const today = projectToday();
    const weekStart = addDays(today, -6);

    const [
      totalChildren,
      withoutSection,
      totalTeachers,
      totalSections,
      totalClasses,
      totalSubjects,
      sessionsToday,
      sessionsUpcoming,
      childrenByClassRaw,
      childrenBySectionRaw,
      classRows,
      sectionRows,
      requestRows,
      attendanceTodayRows,
      attendanceWeekRows,
      teacherAttendanceTodayRows,
      totalNotes,
      totalMessages,
      unreadMessages
    ] = await Promise.all([
      Child.count(),
      Child.count({ where: { section_id: null } }),
      Teacher.count(),
      Section.count(),
      ClassRoom.count(),
      Subject.count(),
      classSession.count({ where: { Date: today } }),
      classSession.count({ where: { Date: { [Op.gt]: today } } }),
      Child.findAll({
        attributes: ['classID', [fn('COUNT', col('PersonID')), 'count']],
        group: ['classID'],
        raw: true
      }),
      Child.findAll({
        attributes: ['section_id', [fn('COUNT', col('PersonID')), 'count']],
        group: ['section_id'],
        raw: true
      }),
      ClassRoom.findAll({ attributes: ['classID', 'className'], raw: true }),
      Section.findAll({ attributes: ['section_id', 'SectionName', 'classID'], raw: true }),
      RegistrationRequest.findAll({
        attributes: ['status', [fn('COUNT', col('id')), 'count']],
        group: ['status'],
        raw: true
      }),
      Attendance.findAll({
        attributes: ['Status', [fn('COUNT', col('AttendanceID')), 'count']],
        where: {
          [Op.and]: [
            sqlWhere(fn('DATE', col('AttendanceDate')), today),
            sqlWhere(col('AttendanceID'), { [Op.eq]: EFFECTIVE_ATTENDANCE_ID })
          ]
        },
        group: ['Status'],
        raw: true
      }),
      Attendance.findAll({
        attributes: [
          [fn('DATE', col('AttendanceDate')), 'day'],
          'Status',
          [fn('COUNT', col('AttendanceID')), 'count']
        ],
        where: {
          [Op.and]: [
            sqlWhere(fn('DATE', col('AttendanceDate')), { [Op.gte]: weekStart }),
            sqlWhere(col('AttendanceID'), { [Op.eq]: EFFECTIVE_ATTENDANCE_ID })
          ]
        },
        group: [fn('DATE', col('AttendanceDate')), 'Status'],
        raw: true
      }),
      TeacherAttendance.findAll({
        attributes: ['Status', [fn('COUNT', col('AttendanceID')), 'count']],
        where: { Date: today },
        group: ['Status'],
        raw: true
      }),
      Note.count(),
      Message.count(),
      Message.count({ where: { isRead: false } })
    ]);

    const classNameById = new Map(classRows.map((c) => [c.classID, c.className]));
    const sectionById = new Map(sectionRows.map((s) => [s.section_id, s]));

    const byClass = childrenByClassRaw
      .filter((row) => row.classID != null)
      .map((row) => ({
        classID: row.classID,
        className: classNameById.get(row.classID) || null,
        count: num(row.count)
      }))
      .sort((a, b) => b.count - a.count);

    const bySection = childrenBySectionRaw
      .filter((row) => row.section_id != null)
      .map((row) => {
        const section = sectionById.get(row.section_id);
        return {
          section_id: row.section_id,
          sectionName: section ? section.SectionName : null,
          classID: section ? section.classID : null,
          className: section ? classNameById.get(section.classID) || null : null,
          count: num(row.count)
        };
      })
      .sort((a, b) => b.count - a.count);

    const requests = { pending: 0, approved: 0, rejected: 0, total: 0 };
    for (const row of requestRows) {
      if (requests[row.status] !== undefined) requests[row.status] = num(row.count);
      requests.total += num(row.count);
    }

    const attendanceToday = statusMap(attendanceTodayRows);
    const attended = attendanceToday.present + attendanceToday.late;
    attendanceToday.rate = attendanceToday.total > 0
      ? Math.round((attended / attendanceToday.total) * 100)
      : 0;

    const weekMap = new Map();
    for (let i = 0; i < 7; i += 1) {
      const day = addDays(weekStart, i);
      weekMap.set(day, { date: day, present: 0, absent: 0, late: 0, excused: 0, total: 0 });
    }
    for (const row of attendanceWeekRows) {
      const day = String(row.day).slice(0, 10);
      const entry = weekMap.get(day);
      if (!entry) continue;
      const key = String(row.Status || '').toLowerCase();
      const count = num(row.count);
      if (entry[key] !== undefined) entry[key] = count;
      entry.total += count;
    }
    const attendanceLast7Days = Array.from(weekMap.values());

    const teacherAttendanceToday = statusMap(teacherAttendanceTodayRows);

    res.json({
      generatedAt: new Date().toISOString(),
      timezone: PROJECT_TIMEZONE,
      today,
      children: {
        total: totalChildren,
        withoutSection,
        byClass,
        bySection
      },
      teachers: { total: totalTeachers },
      sections: { total: totalSections },
      classes: { total: totalClasses },
      subjects: { total: totalSubjects },
      sessions: { today: sessionsToday, upcoming: sessionsUpcoming },
      registrationRequests: requests,
      attendanceToday,
      attendanceLast7Days,
      teacherAttendanceToday,
      notes: { total: totalNotes },
      messages: { total: totalMessages, unread: unreadMessages }
    });
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to load dashboard statistics';
    return next(error);
  }
});

router.get('/activity', auth, authorize('admin', 'secretary'), async (req, res, next) => {
  try {
    const limit = 20;

    const [requestRows, childRows, attendanceRows, reportRows, sessionRows, noteRows] = await Promise.all([
      RegistrationRequest.findAll({
        attributes: ['id', 'status', 'createdAt', 'updatedAt'],
        order: [['updatedAt', 'DESC']],
        limit
      }),
      Child.findAll({
        attributes: ['PersonID', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit
      }),
      Attendance.findAll({
        attributes: ['AttendanceID', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit
      }),
      Report.findAll({
        attributes: ['id', 'generatedBy', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit
      }),
      classSession.findAll({
        attributes: ['SessionID', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit
      }),
      Note.findAll({
        attributes: ['NoteID', 'SenderID', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit
      })
    ]);

    const actorIds = new Set();
    reportRows.forEach((row) => { if (row.generatedBy != null) actorIds.add(row.generatedBy); });
    noteRows.forEach((row) => { if (row.SenderID != null) actorIds.add(row.SenderID); });

    const actors = actorIds.size
      ? await User.findAll({
        where: { id: { [Op.in]: Array.from(actorIds) } },
        attributes: ['id', 'fullName'],
        raw: true
      })
      : [];
    const actorNameById = new Map(actors.map((a) => [a.id, a.fullName]));

    const events = [];

    const push = (type, text, time, actor) => {
      if (!time) return;
      const iso = new Date(time).toISOString();
      events.push({ type, text, time: iso, actor: actor || null });
    };

    for (const row of requestRows) {
      if (row.status === 'approved') {
        push('registration_approved', 'تمت الموافقة على طلب تسجيل', row.updatedAt);
      } else if (row.status === 'rejected') {
        push('registration_rejected', 'تم رفض طلب تسجيل', row.updatedAt);
      } else {
        push('registration_request', 'طلب تسجيل جديد', row.createdAt);
      }
    }

    for (const row of childRows) {
      push('child_added', 'تمت إضافة طفل جديد', row.createdAt);
    }

    for (const row of attendanceRows) {
      push('attendance_recorded', 'تم تسجيل حضور', row.createdAt);
    }

    for (const row of reportRows) {
      push('report_created', 'تم إنشاء تقرير', row.createdAt, actorNameById.get(row.generatedBy));
    }

    for (const row of sessionRows) {
      push('session_added', 'تمت إضافة حصة', row.createdAt);
    }

    for (const row of noteRows) {
      push('note_added', 'تمت إضافة ملاحظة', row.createdAt, actorNameById.get(row.SenderID));
    }

    events.sort((a, b) => new Date(b.time) - new Date(a.time));

    res.json(events.slice(0, 15));
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to load dashboard activity';
    return next(error);
  }
});

module.exports = router;
