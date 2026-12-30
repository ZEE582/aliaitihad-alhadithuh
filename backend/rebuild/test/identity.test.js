'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { testDatabase, stamps } = require('./helpers');
const { identity } = require('../identity');

async function account(db, options) {
  const service = identity(db, options);
  const created = await service.createAccount({ nationalId: '0004321', firstName: 'Test', lastName: 'Adult',
    username: 'teacher@test.local', email: 'teacher@test.local', roles: ['teacher', 'parent'],
    qualification: 'Test qualification', emergencyPhone: '0000000' });
  return { service, created };
}
test('overlapping teacher/guardian shares one Person/User; role switching is authorized', async (t) => {
  const db = await testDatabase(t);
  const { service, created } = await account(db);
  const login = await service.login(created.username, created.tempPassword);
  assert.equal(await db.models.persons.count(), 1);
  assert.equal(await db.models.users.count(), 1);
  const actor = await service.authenticate(login.token);
  assert.deepEqual(new Set(actor.roles), new Set(['teacher', 'parent']));
  await assert.rejects(service.switchRole(actor, 'admin'), { code: 'forbidden' });
  const switched = await service.switchRole(actor, 'teacher');
  assert.equal(switched.activeRole, 'teacher');
  await assert.rejects(service.changePassword(actor, { currentPassword: created.tempPassword,
    newPassword: 'NewPassword123', mustChangePassword: false }), { code: 'forbidden_fields' });
  await service.changePassword(actor, { currentPassword: created.tempPassword, newPassword: 'NewPassword123' });
  assert.equal((await service.authenticate(login.token)).mustChangePassword, false);
});
test('tenth failure locks for 15 minutes; expired lock and successful login reset failures', async (t) => {
  const db = await testDatabase(t);
  let clock = new Date('2026-12-30T09:00:00Z');
  const { service, created } = await account(db, { now: () => clock });
  for (let n = 1; n <= 9; n += 1) await assert.rejects(service.login(created.username, 'WrongPassword1'), { code: 'invalid_credentials' });
  await assert.rejects(service.login(created.username, 'WrongPassword1'), { code: 'account_locked' });
  await assert.rejects(service.login(created.username, created.tempPassword), { code: 'account_locked' });
  clock = new Date(+clock + 15 * 60 * 1000 + 1);
  await service.login(created.username, created.tempPassword);
  const user = await db.models.users.findByPk(created.userId);
  assert.equal(user.failedAttempts, 0);
  assert.equal(user.lockedUntil, null);
});
test('logout is durable across service recreation; child accounts are rejected', async (t) => {
  const db = await testDatabase(t);
  const { service, created } = await account(db);
  const login = await service.login(created.username, created.tempPassword);
  await service.logout(await service.authenticate(login.token));
  await assert.rejects(identity(db).authenticate(login.token), { code: 'unauthorized' });
  const p = await db.models.persons.create({ nationalId: '0009', firstName: 'Child', lastName: 'Test', ...stamps() });
  await db.models.children.create({ personId: p.personId, birthDate: '2022-01-01', gender: 'Female', ...stamps() });
  await assert.rejects(service.createAccount({ personId: p.personId, roles: ['admin'],
    username: 'child@test.local', email: 'child@test.local' }), { code: 'child_account' });
});
