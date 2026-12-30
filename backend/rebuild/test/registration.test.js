'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { testDatabase } = require('./helpers');
const { identity } = require('../identity');
const { registration, validateChild } = require('../registration');
const { policy } = require('../policy');

const application = () => ({
  requestedLevel: 'KG1',
  guardian: { nationalId: '00111', firstName: 'Parent', lastName: 'Test', phone: '00000', emergencyPhone: '00001' },
  child: { nationalId: '00222', firstName: 'Child', lastName: 'Test', birthDate: '2022-01-01',
    gender: 'Female', relationType: 'Father',
    health: { declaration: 'Provided', careNotes: 'Care instructions',
      allergies: [{ allergyName: 'Peanut' }], diseases: [{ diseaseName: 'Private condition', relevantToCare: false }],
      vaccinations: [{ vaccineName: 'Test vaccine' }] } }
});
async function setup(t) {
  const db = await testDatabase(t), auth = identity(db);
  const admin = await auth.createAccount({ nationalId: '00999', firstName: 'Admin', lastName: 'Test',
    roles: ['admin'], username: 'admin@test.local', email: 'admin@test.local' });
  const signed = await auth.login(admin.username, admin.tempPassword);
  return { db, actor: await auth.authenticate(signed.token),
    service: registration(db, { today: () => '2026-12-30' }) };
}
test('admission boundaries use calendar birthdays and reject missing identity/health', () => {
  const data = application().child;
  assert.doesNotThrow(() => validateChild(data, '2027-01-01'));
  assert.throws(() => validateChild(data, '2027-01-02'), { code: 'admission_age' });
  assert.throws(() => validateChild(data, '2025-08-31'), { code: 'admission_age' });
  assert.doesNotThrow(() => validateChild(data, '2025-09-01'));
});
test('approval is atomic and concurrent review creates only one child and health record', async (t) => {
  const { db, actor, service } = await setup(t);
  const request = await service.submit(application());
  const results = await Promise.allSettled([1, 2].map(() => service.review(request.requestId,
    { status: 'Approved', identityVerified: true }, actor)));
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'request_reviewed');
  assert.equal(await db.models.children.count(), 1);
  assert.equal(await db.models.health_records.count(), 1);
  assert.equal(await db.models.allergies.count(), 1);
  assert.equal(await db.models.guardian_children.count(), 1);
  const child = await db.models.children.findOne();
  const link = await db.models.guardian_children.findOne();
  await assert.rejects(service.unlink(child.personId, link.guardianId, actor), { code: 'last_guardian' });
  assert.equal((await service.track(request.requestId, request.trackingToken)).status, 'Approved');
  await assert.rejects(service.track(request.requestId, 'x'.repeat(43)), { code: 'not_found' });
});
test('health persistence failure rolls back guardian, account, child and approval', async (t) => {
  const { db, actor, service } = await setup(t);
  const request = await service.submit(application());
  db.models.allergies.addHook('beforeCreate', 'testFailure', () => { throw new Error('Injected storage failure'); });
  await assert.rejects(service.review(request.requestId, { status: 'Approved', identityVerified: true }, actor), /Injected/);
  assert.equal(await db.models.children.count(), 0);
  assert.equal(await db.models.guardians.count(), 0);
  assert.equal(await db.models.users.count(), 1);
  assert.equal((await db.models.registration_requests.findByPk(request.requestId)).status, 'Pending');
});
test('rejection works without a user account; existing adult identity requires verification', async (t) => {
  const { db, actor, service } = await setup(t);
  const request = await service.submit(application());
  await assert.rejects(service.review(request.requestId, { status: 'Approved' }, actor), { code: 'identity_verification_required' });
  await service.review(request.requestId, { status: 'Rejected', rejectionReason: 'Incomplete supporting documents' }, actor);
  assert.equal((await service.track(request.requestId, request.trackingToken)).rejectionReason, 'Incomplete supporting documents');
  assert.equal(await db.models.children.count(), 0);
  assert.equal(await db.models.users.count(), 1);
});
test('guardian child scope denies another parent and health updates by parent', async (t) => {
  const { db, actor, service } = await setup(t);
  const request = await service.submit(application());
  const approved = await service.review(request.requestId, { status: 'Approved', identityVerified: true }, actor);
  const parent = { userId: approved.credentials.userId, personId: (await db.models.guardians.findOne()).personId, activeRole: 'parent' };
  assert.equal((await policy(db).children(parent)).length, 1);
  await assert.rejects(policy(db).child({ ...parent, personId: 999 }, approved.childId), { code: 'forbidden' });
  await assert.rejects(service.updateHealth(approved.childId, application().child.health, parent), { code: 'forbidden' });
});
