'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { testDatabase, stamps } = require('./helpers');
const { createDatabase } = require('../database');

test('configuration refuses implicit dialect and unsafe test paths', () => {
  assert.throws(() => createDatabase({ dialect: 'postgres' }), /explicitly/);
  assert.throws(() => createDatabase({ dialect: 'sqlite', test: true }), /own kms-test/);
  assert.throws(() => createDatabase({ dialect: 'mysql', database: 'kindergarten_db' }), /must be kms/);
  assert.throws(() => createDatabase({ dialect: 'sqlite' }), /restricted to isolated/);
});

test('migration is repeatable; tables and Sequelize attributes agree', async (t) => {
  const db = await testDatabase(t);
  await db.migrate();
  for (const [name, model] of Object.entries(db.models)) {
    const actual = await db.sequelize.getQueryInterface().describeTable(name);
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(model.rawAttributes).sort(), name);
  }
  if (db.dialect === 'sqlite') {
    const [foreignKeys] = await db.sequelize.query('PRAGMA foreign_keys');
    assert.equal(foreignKeys.foreign_keys, 1);
  } else {
    const [[foreignKeys]] = await db.sequelize.query("SELECT COUNT(*) AS total FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()");
    assert.ok(Number(foreignKeys.total) > 0);
  }
});

test('identity uniqueness, composite subject PK, foreign keys and checks are enforced', async (t) => {
  const { models: m } = await testDatabase(t);
  const person = await m.persons.create({ nationalId: '000123', firstName: 'Test', lastName: 'Person', ...stamps() });
  await assert.rejects(m.persons.create({ nationalId: '000123', firstName: 'Other', lastName: 'Person', ...stamps() }));
  await assert.rejects(m.children.create({ personId: 999, birthDate: '2022-01-01', gender: 'Male', ...stamps() }));
  await m.children.create({ personId: person.personId, birthDate: '2022-01-01', gender: 'Male', ...stamps() });
  await assert.rejects(person.destroy()); // No cascade deleting history.
  await m.subjects.create({ subjectName: 'Math', level: 'KG1', semester: '1', ...stamps() });
  await m.subjects.create({ subjectName: 'Math', level: 'KG2', semester: '1', ...stamps() });
  await assert.rejects(m.subjects.create({ subjectName: 'Math', level: 'KG1', semester: '1', ...stamps() }));
  assert.equal(m.subjects.rawAttributes.SubjectID, undefined);
  const year = await m.academic_years.create({ yearName: 'Test year', startDate: '2026-09-01', endDate: '2027-06-01', ...stamps() });
  await assert.rejects(m.classes.create({ academicYearId: year.academicYearId, className: 'Bad', level: 'KG1', capacity: 0, ...stamps() }));
  await assert.rejects(m.teacher_subjects.create({ teacherId: person.personId, subjectName: 'Missing', level: 'KG1', semester: '1' }));
});

test('concurrent writes and a rejected write release the queue', async (t) => {
  const db = await testDatabase(t);
  const jobs = Array.from({ length: 12 }, (_, index) => db.write((transaction) =>
    db.models.persons.create({ nationalId: `800${index}`, firstName: 'Concurrent',
      lastName: String(index), ...stamps() }, { transaction })));
  assert.equal((await Promise.all(jobs)).length, 12);
  await assert.rejects(db.write(() => { throw new Error('Injected write failure'); }), /Injected write failure/);
  await db.write((transaction) => db.models.persons.create({
    nationalId: '89999', firstName: 'After', lastName: 'Rollback', ...stamps()
  }, { transaction }));
  assert.equal(await db.models.persons.count(), 13);
});
