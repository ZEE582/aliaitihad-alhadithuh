'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { testDatabase, stamps } = require('./helpers');
const academics = require('../academics');

async function fixtures(db) {
  const m = db.models, service = academics(db);
  const year = await service.year({ yearName: '2026/27', startDate: '2026-09-01', endDate: '2027-08-31' });
  const c = await service.classroom({ academicYearId: year.academicYearId, className: 'A', level: 'KG1', capacity: 1 });
  const c2 = await service.classroom({ academicYearId: year.academicYearId, className: 'B', level: 'KG1', capacity: 2 });
  const children = [];
  for (let i = 0; i < 2; i += 1) {
    const p = await m.persons.create({ nationalId: `000${i}`, firstName: 'Child', lastName: `${i}`, ...stamps() });
    await m.children.create({ personId: p.personId, birthDate: '2022-01-01', gender: 'Female', ...stamps() });
    children.push(p.personId);
  }
  return { service, year, c, c2, children };
}

test('last seat is serialized across competing transactions; lowering capacity is checked', async (t) => {
  const db = await testDatabase(t);
  const { service, c, c2, children } = await fixtures(db);
  const results = await Promise.allSettled(children.map((childId) => service.enroll({
    childId, classId: c.classId, enrollmentDate: '2026-09-01'
  })));
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'class_full');
  await service.enroll({ childId: children[0], classId: c2.classId, enrollmentDate: '2026-10-01', transfer: true });
  await service.enroll({ childId: children[1], classId: c2.classId, enrollmentDate: '2026-10-01', transfer: true });
  await assert.rejects(service.classroom({ className: 'B', level: 'KG1', capacity: 1 }, null, c2.classId),
    { code: 'class_full' });
});

test('transfer preserves history and composite FK refuses attendance for another child', async (t) => {
  const db = await testDatabase(t);
  const { service, c, c2, children } = await fixtures(db);
  const first = await service.enroll({ childId: children[0], classId: c.classId, enrollmentDate: '2026-09-01' });
  await assert.rejects(service.enroll({ childId: children[0], classId: c2.classId, enrollmentDate: '2026-09-02' }),
    { code: 'already_enrolled' });
  await service.enroll({ childId: children[0], classId: c2.classId, enrollmentDate: '2026-10-01', transfer: true });
  assert.equal((await first.reload()).status, 'Ended');
  assert.equal(await db.models.enrollments.count({ where: { childId: children[0] } }), 2);
  await assert.rejects(db.models.enrollments.create({ childId: children[0], classId: c.classId,
    academicYearId: c.academicYearId, enrollmentDate: '2026-11-01', status: 'Active',
    activeChildId: children[0], ...stamps() }));
});
