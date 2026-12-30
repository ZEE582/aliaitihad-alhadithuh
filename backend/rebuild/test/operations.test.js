'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { testDatabase } = require('./helpers');
const { identity } = require('../identity');
const { registration } = require('../registration');
const academics = require('../academics');
const operations = require('../operations');
const { policy } = require('../policy');

async function setup(t) {
  const db = await testDatabase(t), auth = identity(db), a = academics(db);
  const op = operations(db, { today: () => '2026-12-30' });
  const admin = await auth.createAccount({ nationalId: '900', firstName: 'Admin', lastName: 'Test', username: 'admin@local.test',
    email: 'admin@local.test', roles: ['admin'] });
  const actor = { userId: admin.userId, activeRole: 'admin' };
  const teacherAccount = await auth.createAccount({ nationalId: '901', firstName: 'Teacher', lastName: 'Test',
    username: 'teacher@local.test', email: 'teacher@local.test', roles: ['teacher'], qualification: 'Test' });
  const teacherUser = await db.models.users.findByPk(teacherAccount.userId);
  const teacher = { userId: teacherAccount.userId, personId: teacherUser.personId, activeRole: 'teacher' };
  const year = await a.year({ yearName: '2026', startDate: '2026-01-01', endDate: '2026-12-31' }, actor);
  await a.term({ academicYearId: year.academicYearId, semester: '1', startDate: '2026-01-01', endDate: '2026-12-31' }, actor);
  const c = await a.classroom({ academicYearId: year.academicYearId, className: 'A', level: 'KG1', capacity: 5 }, actor);
  await a.homeroom({ classId: c.classId, teacherId: teacher.personId, assignedFrom: '2026-01-01' }, actor);
  const reg = registration(db, { today: () => '2026-12-30' });
  const guardian = await db.write((transaction) => reg.resolveGuardian({ nationalId: '902', firstName: 'Father', lastName: 'Test',
    phone: '000', emergencyPhone: '001' }, true, actor, transaction));
  const child = await reg.addChild({ guardianId: guardian.guardianId, classId: c.classId, enrollmentDate: '2026-12-01',
    nationalId: '903', firstName: 'Child', lastName: 'Test', birthDate: '2022-01-01', gender: 'Female', relationType: 'Father',
    health: { declaration: 'Provided', careNotes: 'Relevant care', generalNotes: 'Private notes',
      diseases: [{ diseaseName: 'Private history', relevantToCare: false }], vaccinations: [{ vaccineName: 'Private vaccine' }] } }, actor);
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-06', '2026-12-07', '2026-12-08'];
  await a.calendar(year.academicYearId, days.map((calendarDate) => ({ calendarDate, isSchoolDay: true })), actor);
  return { db, auth, a, op, actor, teacher, childId: child.childId, c, year, days, guardian };
}
test('weekly schedule rejects level mismatch and overlapping free-time intervals', async (t) => {
  const { db, op, actor, teacher, c, year } = await setup(t);
  await op.subject({ subjectName: 'Math', level: 'KG1', semester: '1' }, actor);
  const data = { classId: c.classId, teacherId: teacher.personId, subjectName: 'Math', subjectLevel: 'KG1',
    academicYearId: year.academicYearId, semester: '1', weekday: 0, startMinute: 540, endMinute: 585 };
  await assert.rejects(op.schedule({ ...data, subjectLevel: 'KG2' }, actor), { code: 'level_mismatch' });
  const results = await Promise.allSettled([op.schedule(data, actor), op.schedule({ ...data, startMinute: 560, endMinute: 600 }, actor)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'session_conflict');
  assert.equal(await db.models.class_sessions.count(), 1);
});
test('single daily attendance, holidays/missing days, warning once, corrections cancel and restore without duplicates', async (t) => {
  const { db, op, actor, teacher, childId, days } = await setup(t);
  await assert.rejects(op.attendance({ childId, attendanceDate: '2026-12-04', status: 'Absent', isExcused: false }, actor),
    { code: 'not_school_day' });
  await assert.rejects(op.attendance({ childId, attendanceDate: days[0], status: 'Absent', isExcused: true }, actor),
    { code: 'validation' });
  for (const attendanceDate of [days[0], days[1], days[3]]) {
    await op.attendance({ childId, attendanceDate, status: 'Absent', isExcused: false }, teacher);
  }
  assert.equal(await db.models.absence_warnings.count(), 0);
  await op.attendance({ childId, attendanceDate: days[2], status: 'Absent', isExcused: true, excuse: 'Medical appointment' }, actor);
  assert.equal(await db.models.absence_warnings.count(), 1);
  assert.equal(await db.models.notifications.count({ where: { type: 'absence_warning' } }), 2);
  for (const attendanceDate of days.slice(4)) await op.attendance({ childId, attendanceDate, status: 'Absent', isExcused: false }, actor);
  assert.equal(await db.models.absence_warnings.count(), 1);
  await op.attendance({ childId, attendanceDate: days[2], status: 'Present' }, actor);
  assert.ok((await db.models.absence_warnings.findOne()).cancelledAt);
  await op.attendance({ childId, attendanceDate: days[2], status: 'Absent', isExcused: false }, actor);
  assert.equal(await db.models.child_attendance.count(), 6);
  assert.equal(await db.models.notifications.count({ where: { type: 'absence_warning' } }), 2);
  assert.equal((await db.models.absence_warnings.findOne()).cancelledAt, null);
});
test('teacher field projection, secretary teacher attendance ban and private reply authorization', async (t) => {
  const { op, actor, teacher, db, childId, guardian } = await setup(t);
  const visible = await policy(db).children(teacher);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].nationalId, undefined);
  assert.equal(visible[0].health.generalNotes, undefined);
  assert.equal(visible[0].health.vaccinations, undefined);
  assert.deepEqual(visible[0].health.diseases, []);
  await assert.rejects(op.attendance({ teacherId: teacher.personId, attendanceDate: '2026-12-01', status: 'Present' },
    { ...actor, activeRole: 'secretary' }, true), { code: 'forbidden' });
  const parent = { userId: guardian.userId, personId: guardian.guardianId, activeRole: 'parent' };
  const original = await op.communicate({ receiverUserId: teacher.userId, childId, text: 'Private parent message' }, parent);
  await assert.rejects(op.communicate({ receiverUserId: teacher.userId, childId, text: 'Unauthorized reference',
    replyToMessageId: original.messageId }, actor), { code: 'forbidden' });
  const reply = await op.communicate({ receiverUserId: parent.userId, childId, text: 'Authorized reply',
    replyToMessageId: original.messageId }, teacher);
  assert.equal(reply.childId, childId);
  assert.equal((await op.conversations(actor)).length, 0);
});
