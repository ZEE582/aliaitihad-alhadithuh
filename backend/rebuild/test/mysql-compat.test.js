'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const { createDatabase } = require('../database');
const academics = require('../academics');
const { registration } = require('../registration');
const { identity } = require('../identity');

const stamps = () => ({ createdAt: new Date(), updatedAt: new Date() });
const configured = !!(process.env.KMS_MYSQL_TEST_HOST && process.env.KMS_MYSQL_TEST_USER &&
  process.env.KMS_MYSQL_TEST_PASSWORD && process.env.KMS_MYSQL_TEST_PORT);

test('MySQL-compatible isolated migration, constraints and concurrent transactions', { skip: !configured }, async () => {
  const host = process.env.KMS_MYSQL_TEST_HOST;
  const port = Number(process.env.KMS_MYSQL_TEST_PORT);
  const user = process.env.KMS_MYSQL_TEST_USER;
  const password = process.env.KMS_MYSQL_TEST_PASSWORD;
  const database = `kms_rebuild_test_${crypto.randomBytes(8).toString('hex')}`;
  const admin = await mysql.createConnection({ host, port, user, password });
  let db, created = false;
  try {
    const [[server]] = await admin.query('SELECT VERSION() AS version, @@port AS port, @@datadir AS datadir');
    assert.equal(Number(server.port), port);
    assert.match(server.version, /^8\./);
    assert.doesNotMatch(server.version, /mariadb/i);
    console.log(`MySQL-compatible test server: ${server.version} on ${host}:${port}`);
    await admin.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    created = true;
    db = createDatabase({ dialect: 'mysql', database, host, port, user, password, ssl: false, test: true });
    await db.migrate();
    await db.migrate();
    const m = db.models;
    for (const [name, model] of Object.entries(m)) {
      const actual = await db.sequelize.getQueryInterface().describeTable(name);
      assert.deepEqual(Object.keys(actual).sort(), Object.keys(model.rawAttributes).sort(), name);
    }
    const p = await m.persons.create({ nationalId: '5550001', firstName: 'Child', lastName: 'One', ...stamps() });
    await assert.rejects(m.persons.create({ nationalId: '5550001', firstName: 'Duplicate', lastName: 'One', ...stamps() }));
    await assert.rejects(m.children.create({ personId: 999999, birthDate: '2022-01-01', gender: 'Male', ...stamps() }));
    await m.children.create({ personId: p.personId, birthDate: '2022-01-01', gender: 'Male', ...stamps() });
    await assert.rejects(p.destroy());
    await assert.rejects(m.classes.create({ academicYearId: 999999, className: 'Invalid', level: 'KG1', capacity: 0, ...stamps() }));
    await m.subjects.create({ subjectName: 'Math', level: 'KG1', semester: '1', ...stamps() });
    await assert.rejects(m.subjects.create({ subjectName: 'Math', level: 'KG1', semester: '1', ...stamps() }));
    const service = academics(db);
    const year = await service.year({ yearName: '2026/27', startDate: '2026-09-01', endDate: '2027-08-31' });
    await assert.rejects(m.classes.create({ academicYearId: year.academicYearId, className: 'Zero',
      level: 'KG1', capacity: 0, ...stamps() })); // Valid FK; CHECK alone must reject zero.
    const classroom = await service.classroom({ academicYearId: year.academicYearId, className: 'A', level: 'KG1', capacity: 1 });
    const p2 = await m.persons.create({ nationalId: '5550002', firstName: 'Child', lastName: 'Two', ...stamps() });
    await m.children.create({ personId: p2.personId, birthDate: '2022-01-01', gender: 'Female', ...stamps() });
    const race = await Promise.allSettled([p.personId, p2.personId].map((childId) =>
      service.enroll({ childId, classId: classroom.classId, enrollmentDate: '2026-09-01' })));
    assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(race.find((r) => r.status === 'rejected').reason.code, 'class_full');
    assert.equal(await m.enrollments.count(), 1);
    const auth = identity(db);
    const account = await auth.createAccount({ nationalId: '5550003', firstName: 'Admin', lastName: 'Test',
      roles: ['admin'], username: 'admin@mysql.test', email: 'admin@mysql.test' });
    const login = await auth.login(account.username, account.tempPassword);
    const actor = await auth.authenticate(login.token);
    const reg = registration(db, { today: () => '2026-12-30' });
    const request = await reg.submit({ requestedLevel: 'KG1',
      guardian: { nationalId: '5550004', firstName: 'Parent', lastName: 'Test', phone: '0500000001', emergencyPhone: '0500000002' },
      child: { nationalId: '5550005', firstName: 'Child', lastName: 'Test', birthDate: '2022-01-01',
        gender: 'Male', relationType: 'Father', health: { declaration: 'Provided',
          allergies: [{ allergyName: 'Test allergen' }] } } });
    m.allergies.addHook('beforeCreate', 'mysqlRollback', () => { throw new Error('Injected MySQL failure'); });
    await assert.rejects(reg.review(request.requestId, { status: 'Approved', identityVerified: true }, actor), /Injected MySQL failure/);
    m.allergies.removeHook('beforeCreate', 'mysqlRollback');
    assert.equal((await m.registration_requests.findByPk(request.requestId)).status, 'Pending');
    assert.equal(await m.guardians.count(), 0);
    assert.equal(await m.allergies.count(), 0);
    const approved = await reg.review(request.requestId, { status: 'Approved', identityVerified: true }, actor);
    assert.equal((await m.registration_requests.findByPk(request.requestId)).status, 'Approved');
    assert.equal(await m.allergies.count(), 1);
    assert.ok(approved.childId);
  } finally {
    if (db) await db.sequelize.close();
    // Only this randomly generated database, created above, is removed.
    if (created) await admin.query(`DROP DATABASE \`${database}\``);
    await admin.end();
  }
});
