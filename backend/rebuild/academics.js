'use strict';

const { Op } = require('sequelize');
const { requireValue: check, dateOnly, requiredText, stamps, fail } = require('./validation');

function academics(db) {
  const m = db.models;
  const within = (value, start, end) => value >= start && value <= end;
  async function audit(actor, action, entityType, entityId, fields, transaction) {
    if (!actor) return; // Bootstrap/test setup only; API operations always supply an actor.
    await m.audit_logs.create({ actorUserId: actor.userId, activeRole: actor.activeRole,
      action, entityType, entityId: String(entityId), occurredAt: new Date(),
      changedFields: JSON.stringify(fields) }, { transaction });
  }
  async function year(data, actor) {
    const startDate = dateOnly(data.startDate), endDate = dateOnly(data.endDate);
    check(endDate >= startDate, 'invalid_range', 'Year end precedes start');
    return db.write(async (transaction) => {
      const row = await m.academic_years.create({ yearName: requiredText(data.yearName, 'yearName', 80),
        startDate, endDate, ...stamps() }, { transaction });
      await audit(actor, 'create', 'academicYear', row.academicYearId, ['yearName', 'dates'], transaction);
      return row;
    });
  }
  async function term(data, actor) {
    return db.write(async (transaction) => {
      const y = await m.academic_years.findByPk(data.academicYearId, { transaction });
      check(y, 'year_not_found', 'Academic year not found', 404);
      const startDate = dateOnly(data.startDate), endDate = dateOnly(data.endDate);
      check(startDate <= endDate && within(startDate, y.startDate, y.endDate) && within(endDate, y.startDate, y.endDate),
        'invalid_range', 'Term must be inside academic year');
      const row = await m.academic_terms.create({ academicYearId: y.academicYearId,
        semester: requiredText(data.semester, 'semester', 40), startDate, endDate, ...stamps() }, { transaction });
      await audit(actor, 'create', 'academicTerm', `${y.academicYearId}:${row.semester}`, ['dates'], transaction);
      return row;
    });
  }
  async function calendar(academicYearId, entries, actor) {
    check(Array.isArray(entries) && entries.length <= 366, 'invalid_calendar', 'Calendar accepts up to 366 explicit dates');
    return db.write(async (transaction) => {
      const y = await m.academic_years.findByPk(academicYearId, { transaction });
      check(y, 'year_not_found', 'Academic year not found', 404);
      for (const entry of entries) {
        const calendarDate = dateOnly(entry.calendarDate);
        check(within(calendarDate, y.startDate, y.endDate), 'invalid_calendar', 'Date outside academic year');
        check(typeof entry.isSchoolDay === 'boolean', 'invalid_calendar', 'isSchoolDay must be boolean');
        // Reclassifying an already recorded school day must not invalidate history.
        if (!entry.isSchoolDay) {
          const enrollmentIds = (await m.enrollments.findAll({ where: { academicYearId }, transaction })).map((e) => e.enrollmentId);
          const count = await m.child_attendance.count({ where: { attendanceDate: calendarDate,
            enrollmentId: { [Op.in]: enrollmentIds } }, transaction });
          check(!count, 'calendar_has_attendance', 'Cannot turn a recorded attendance day into a holiday', 409);
        }
        await m.academic_calendar.upsert({ academicYearId, calendarDate, isSchoolDay: entry.isSchoolDay,
          reason: entry.reason || null }, { transaction });
      }
      await audit(actor, 'update', 'academicCalendar', academicYearId, ['calendarDates'], transaction);
      return { success: true };
    });
  }
  async function classroom(data, actor, classId) {
    check(Number.isInteger(data.capacity) && data.capacity > 0, 'capacity', 'Capacity must be a positive integer');
    return db.write(async (transaction) => {
      const existing = classId ? await m.classes.findByPk(classId, { transaction }) : null;
      if (classId && !existing) fail(404, 'class_not_found', 'Class not found');
      const academicYearId = existing?.academicYearId || data.academicYearId;
      const y = await m.academic_years.findByPk(academicYearId, { transaction });
      check(y && y.status === 'Active', 'year_not_found', 'Active academic year required');
      if (existing) {
        check(data.academicYearId === undefined || Number(data.academicYearId) === academicYearId,
          'immutable_year', 'A historical class cannot change academic year');
        const occupied = await m.enrollments.count({ where: { classId, status: 'Active' }, transaction });
        check(data.capacity >= occupied, 'class_full', 'Capacity cannot be below occupancy', 409);
        if (data.level !== existing.level) {
          check(!(await m.class_sessions.count({ where: { classId }, transaction })),
            'class_has_schedule', 'Cannot change a scheduled class level', 409);
        }
      }
      const payload = { className: requiredText(data.className, 'className', 100),
        level: requiredText(data.level, 'level', 40), capacity: data.capacity, updatedAt: new Date() };
      const row = existing ? await existing.update(payload, { transaction }) :
        await m.classes.create({ ...payload, academicYearId, ...stamps() }, { transaction });
      await audit(actor, existing ? 'update' : 'create', 'class', row.classId, Object.keys(payload), transaction);
      return row;
    });
  }
  async function enrollInside(data, actor, transaction) {
    const enrollmentDate = dateOnly(data.enrollmentDate);
    const child = await m.children.findByPk(data.childId, { transaction });
    check(child?.status === 'Active', 'child_not_found', 'Active child required', 404);
    const target = await m.classes.findByPk(data.classId, { transaction });
    check(target?.status === 'Active', 'class_not_found', 'Active class required', 404);
    const y = await m.academic_years.findByPk(target.academicYearId, { transaction });
    check(within(enrollmentDate, y.startDate, y.endDate), 'invalid_range', 'Enrollment outside academic year');
    const current = await m.enrollments.findOne({ where: { childId: data.childId, status: 'Active' }, transaction });
    if (current) {
      check(data.transfer === true, 'already_enrolled', 'Child already has active enrollment', 409);
      check(current.classId !== target.classId, 'already_enrolled', 'Child is already in this class', 409);
      check(enrollmentDate > current.enrollmentDate, 'invalid_transfer_date', 'Transfer must follow enrollment date');
      const later = await m.child_attendance.count({ where: { enrollmentId: current.enrollmentId,
        attendanceDate: { [Op.gte]: enrollmentDate } }, transaction });
      check(!later, 'historical_attendance', 'Transfer cannot rewrite existing attendance context', 409);
    }
    const historicOverlap = await m.enrollments.count({ where: {
      childId: data.childId, status: 'Ended',
      endedAt: { [Op.gt]: enrollmentDate }
    }, transaction });
    check(!historicOverlap, 'enrollment_overlap', 'Enrollment overlaps historical enrollment', 409);
    const occupied = await m.enrollments.count({ where: { classId: target.classId, status: 'Active' }, transaction });
    check(occupied < target.capacity, 'class_full', 'Class capacity reached', 409);
    if (current) await current.update({ status: 'Ended', endedAt: enrollmentDate,
      activeChildId: null, updatedAt: new Date() }, { transaction });
    const row = await m.enrollments.create({ childId: child.personId, classId: target.classId,
      academicYearId: target.academicYearId, enrollmentDate, status: 'Active',
      activeChildId: child.personId, ...stamps() }, { transaction });
    await audit(actor, current ? 'transfer' : 'enroll', 'enrollment', row.enrollmentId, ['classId', 'enrollmentDate'], transaction);
    return row;
  }
  const enroll = (data, actor) => db.write((transaction) => enrollInside(data, actor, transaction));

  async function homeroom(data, actor) {
    const assignedFrom = dateOnly(data.assignedFrom);
    return db.write(async (transaction) => {
      const c = await m.classes.findByPk(data.classId, { transaction });
      const teacher = await m.teachers.findByPk(data.teacherId, { transaction });
      check(c?.status === 'Active' && teacher?.status === 'Active', 'invalid_assignment', 'Active class and teacher required');
      const y = await m.academic_years.findByPk(c.academicYearId, { transaction });
      check(within(assignedFrom, y.startDate, y.endDate), 'invalid_range', 'Assignment outside academic year');
      const assignments = await m.homeroom_assignments.findAll({ transaction });
      // One open-ended homeroom responsibility per teacher across all years:
      // a previous assignment must be closed before another class is assigned.
      const conflicts = assignments.filter((a) => a.teacherId === teacher.personId &&
        a.classId !== c.classId && (!a.assignedUntil || a.assignedUntil > assignedFrom));
      check(!conflicts.length, 'teacher_assigned', 'Teacher already has an active homeroom assignment in another class', 409);
      const current = assignments.find((a) => a.classId === c.classId && !a.assignedUntil);
      if (current) {
        check(assignedFrom > current.assignedFrom, 'invalid_range', 'New assignment must follow current start');
        await current.update({ assignedUntil: assignedFrom, activeClassId: null, updatedAt: new Date() }, { transaction });
      }
      check(!assignments.some((a) => a.classId === c.classId && a.assignedUntil && a.assignedUntil > assignedFrom),
        'assignment_overlap', 'Historical assignment overlaps', 409);
      const row = await m.homeroom_assignments.create({ classId: c.classId, teacherId: teacher.personId,
        assignedFrom, activeClassId: c.classId, ...stamps() }, { transaction });
      await audit(actor, 'assign', 'homeroom', row.assignmentId, ['teacherId', 'assignedFrom'], transaction);
      return row;
    });
  }
  return { year, term, calendar, classroom, enroll, enrollInside, homeroom, audit };
}
module.exports = academics;
