'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { testDatabase } = require('./helpers');
const { createApp } = require('../app');
const { identity } = require('../identity');
const academics = require('../academics');
const operations = require('../operations');
const { registration } = require('../registration');

const DAY = '2026-12-30';

async function harness(t) {
  const db = await testDatabase(t);
  const options = { today: () => DAY, uploadDirectory: path.join(path.dirname(db.storage), 'files') };
  const auth = identity(db, options), a = academics(db), op = operations(db, options), reg = registration(db, options);
  const app = createApp(db, options);
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(method, endpoint, body, token) {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const response = await fetch(`${base}${endpoint}`, { method,
      headers: { ...(!isForm && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: isForm ? body : JSON.stringify(body) } : {}) });
    const contentType = response.headers.get('content-type') || '';
    return { status: response.status, body: contentType.includes('json') ? await response.json() : await response.arrayBuffer() };
  }
  async function account(role, nationalId, extra = {}) {
    const created = await auth.createAccount({ nationalId, firstName: role, lastName: 'Test',
      username: `${role}${nationalId}@local.test`, email: `${role}${nationalId}@local.test`,
      roles: [role], ...extra });
    const login = await request('POST', '/auth/login', { username: created.username, password: created.tempPassword });
    assert.equal(login.status, 200);
    const changed = await request('POST', '/auth/password', {
      currentPassword: created.tempPassword, newPassword: `Changed${nationalId}1`
    }, login.body.token);
    assert.equal(changed.status, 200);
    return { ...created, token: login.body.token, password: `Changed${nationalId}1`, actor: changed.body };
  }
  async function seed() {
    const adminAcc = await account('admin', '9000');
    const secAcc = await account('secretary', '9001');
    const teacherAcc = await account('teacher', '9002', { qualification: 'BA' });
    const parentAcc = await account('parent', '9003', { emergencyPhone: '0500000000' });
    const actor = { userId: adminAcc.userId, activeRole: 'admin' };
    const year = await a.year({ yearName: '2026/27', startDate: '2026-01-01', endDate: '2026-12-31' }, actor);
    const term = await a.term({ academicYearId: year.academicYearId, semester: '1',
      startDate: '2026-01-01', endDate: '2026-12-31' }, actor);
    const classA = await a.classroom({ academicYearId: year.academicYearId, className: 'A', level: 'KG1', capacity: 5 }, actor);
    const classB = await a.classroom({ academicYearId: year.academicYearId, className: 'B', level: 'KG1', capacity: 5 }, actor);
    const teacherPerson = (await db.models.users.findByPk(teacherAcc.userId)).personId;
    await a.homeroom({ classId: classA.classId, teacherId: teacherPerson, assignedFrom: '2026-01-01' }, actor);
    await a.calendar(year.academicYearId, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']
      .map((calendarDate) => ({ calendarDate, isSchoolDay: true })), actor);
    const parentPerson = (await db.models.users.findByPk(parentAcc.userId)).personId;
    const child = await reg.addChild({ guardianId: parentPerson, classId: classA.classId, enrollmentDate: '2026-12-01',
      nationalId: '9100', firstName: 'Child', lastName: 'Test', birthDate: '2022-01-01', gender: 'Female',
      relationType: 'Father', health: { declaration: 'None' } }, actor);
    await op.subject({ subjectName: 'Math', level: 'KG1', semester: '1' }, actor);
    const session = await op.schedule({ classId: classA.classId, teacherId: teacherPerson,
      academicYearId: year.academicYearId, semester: '1', subjectName: 'Math', subjectLevel: 'KG1',
      weekday: 2, startMinute: 540, endMinute: 585 }, actor);
    await op.attendance({ childId: child.childId, attendanceDate: '2026-12-01', status: 'Absent', isExcused: false }, actor);
    await op.attendance({ childId: child.childId, attendanceDate: '2026-12-02', status: 'Present' }, actor);
    return { adminAcc, secAcc, teacherAcc, parentAcc, year, term, classA, classB,
      teacherPerson, parentPerson, childId: child.childId, session, actor };
  }
  return { db, auth, a, op, reg, request, account, seed };
}

test('HTTP permission matrix, enriched scope reads and secretary audit exclusions', async (t) => {
  const h = await harness(t);
  const s = await h.seed();
  const { request } = h;
  for (const endpoint of ['/users', '/teachers', '/teacher-attendance']) {
    assert.equal((await request('GET', endpoint, undefined, s.secAcc.token)).status, 403, endpoint);
  }
  assert.equal((await request('GET', '/teacher-attendance', undefined, s.teacherAcc.token)).status, 200);
  assert.equal((await request('POST', '/teacher-attendance', { teacherId: s.teacherPerson,
    attendanceDate: '2026-12-01', status: 'Present' }, s.teacherAcc.token)).status, 403);
  assert.equal((await request('POST', '/teacher-attendance', { teacherId: s.teacherPerson,
    attendanceDate: '2026-12-05', status: 'Present' }, s.adminAcc.token)).body.code, 'not_school_day');
  assert.equal((await request('POST', '/teacher-attendance', { teacherId: s.teacherPerson,
    attendanceDate: '2026-12-01', status: 'Present' }, s.adminAcc.token)).status, 200);

  const classes = await request('GET', '/classes', undefined, s.secAcc.token);
  assert.equal(classes.status, 200);
  assert.equal(classes.body.length, 2);
  assert.equal(classes.body.find((c) => c.classId === s.classA.classId).teacherName, 'teacher Test');
  assert.equal(classes.body.find((c) => c.classId === s.classA.classId).childCount, 1);
  const classChildren = await request('GET', `/classes/${s.classA.classId}/children`, undefined, s.teacherAcc.token);
  assert.equal(classChildren.status, 200);
  assert.equal(classChildren.body.length, 1);
  assert.equal((await request('GET', `/classes/${s.classB.classId}/children`, undefined, s.teacherAcc.token)).status, 403);

  for (const token of [s.teacherAcc.token, s.parentAcc.token]) {
    assert.equal((await request('GET', '/academic-terms', undefined, token)).status, 200);
    assert.equal((await request('GET', `/calendar/${s.year.academicYearId}`, undefined, token)).status, 200);
    assert.ok((await request('GET', '/subjects', undefined, token)).body.length >= 1);
  }
  assert.equal((await request('GET', `/teachers/${s.teacherPerson}/schedule`, undefined, s.adminAcc.token)).body.length, 1);
  assert.equal((await request('GET', `/teachers/${s.teacherPerson}/schedule`, undefined, s.secAcc.token)).status, 403);
  assert.equal((await request('GET', '/dashboard/stats', undefined, s.adminAcc.token)).body.totalChildren, 1);
  assert.equal((await request('GET', '/dashboard/stats', undefined, s.parentAcc.token)).body.unreadMessages >= 0, true);
  const activity = await request('GET', '/dashboard/activity', undefined, s.secAcc.token);
  assert.equal(activity.status, 200);
  assert.ok(activity.body.length > 0);

  const adminChildren = await request('GET', '/children', undefined, s.adminAcc.token);
  assert.equal(adminChildren.body[0].guardians.length, 1);
  assert.equal(adminChildren.body[0].guardians[0].phone, '0500000000');
  assert.equal(adminChildren.body[0].parentPhone, '0500000000');
  assert.equal(adminChildren.body[0].classroom, 'A');
  const parentChildren = await request('GET', '/children', undefined, s.parentAcc.token);
  assert.equal(parentChildren.body.length, 1);
  assert.equal(parentChildren.body[0].nationalId, '9100');
  assert.equal(parentChildren.body[0].teacherUserId, s.teacherAcc.userId);
  const teacherChildren = await request('GET', '/children', undefined, s.teacherAcc.token);
  assert.equal(teacherChildren.body[0].nationalId, undefined);
  assert.equal(teacherChildren.body[0].guardians, undefined);
  assert.equal((await request('GET', `/children/${s.childId}/health`, undefined, s.parentAcc.token)).status, 200);
  assert.equal((await request('PUT', `/children/${s.childId}/health`, { declaration: 'None' }, s.parentAcc.token)).status, 403);

  const parents = await request('GET', '/parents', undefined, s.secAcc.token);
  assert.equal(parents.body.length, 1);
  assert.equal(parents.body[0].children[0].childId, s.childId);
  assert.equal(parents.body[0].username, s.parentAcc.username);

  const range = await request('GET', `/attendance/range?from=2026-12-01&to=2026-12-02`, undefined, s.parentAcc.token);
  assert.equal(range.body.length, 2);
  const absenceDays = await request('GET', `/attendance/absence-days?childId=${s.childId}`, undefined, s.teacherAcc.token);
  assert.equal(absenceDays.body.length, 1);
  const dashboard = await request('GET', '/dashboard/stats', undefined, s.secAcc.token);
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.children.total, 1);
  assert.equal(dashboard.body.teachers.total, 0);
  assert.equal(dashboard.body.attendanceLast7Days.length, 7);
  const audit = await request('GET', '/audit', undefined, s.secAcc.token);
  assert.ok(audit.body.every((row) => !['user', 'teacher', 'teacherAttendance', 'profile'].includes(row.entityType)));

  const settings = await request('GET', '/settings', undefined, s.adminAcc.token);
  assert.equal(settings.body.inAppNotifications, true);
  assert.equal(settings.body.policies.automaticBackup, false);
  assert.equal((await request('PUT', '/settings', { inAppNotifications: false }, s.secAcc.token)).status, 403);
  assert.equal((await request('PUT', '/settings', { inAppNotifications: false }, s.adminAcc.token))
    .body.inAppNotifications, false);
  assert.equal((await request('GET', '/notifications', undefined, s.parentAcc.token)).body.length, 0);
});

test('account guards, self profile update, reset password and last-admin protection', async (t) => {
  const h = await harness(t);
  const s = await h.seed();
  const { request } = h;
  const users = await request('GET', '/users', undefined, s.adminAcc.token);
  assert.equal(users.status, 200);
  assert.ok(users.body.every((u) => u.roleType && u.createdAt));
  assert.equal((await request('PUT', `/users/${s.adminAcc.userId}`,
    { phone: '0501234567', fullName: 'Admin Updated Name' }, s.adminAcc.token)).body.fullName, 'Admin Updated Name');
  assert.equal((await request('PUT', `/users/${s.adminAcc.userId}`,
    { personId: 1, roles: ['parent'], mustChangePassword: false }, s.adminAcc.token)).body.code, 'forbidden_fields');
  assert.equal((await request('PUT', `/users/${s.parentAcc.userId}`,
    { email: 'hijack@local.test' }, s.parentAcc.token)).body.code, 'forbidden_fields');
  assert.equal((await request('PUT', `/users/${s.adminAcc.userId}`,
    { email: 'admin-new@local.test' }, s.adminAcc.token)).status, 200);

  const reset = await request('POST', `/users/${s.parentAcc.userId}/reset-password`, undefined, s.adminAcc.token);
  assert.equal(reset.status, 200);
  assert.match(reset.body.tempPassword, /^K.+$/);
  assert.equal((await request('GET', '/auth/me', undefined, s.parentAcc.token)).status, 401);
  const relogin = await request('POST', '/auth/login', { username: s.parentAcc.username, password: reset.body.tempPassword });
  assert.equal((await request('GET', '/children', undefined, relogin.body.token)).body.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal((await request('POST', '/auth/password', {
    currentPassword: reset.body.tempPassword, newPassword: 'ParentNewPass9'
  }, relogin.body.token)).status, 200);

  await assert.rejects(h.auth.assertNotLastAdmin(await h.db.models.users.findByPk(s.adminAcc.userId)),
    { code: 'last_admin' });
  await assert.rejects(h.auth.setAccountStatus(
    { userId: s.parentAcc.userId, activeRole: 'admin' }, s.adminAcc.userId, 'Inactive'), { code: 'last_admin' });
});

test('registration sanitization, twins require explicit classes and rejection notifies verified parent', async (t) => {
  const h = await harness(t);
  const s = await h.seed();
  const { request } = h;
  const application = {
    requestedLevel: 'KG1', injectedField: 'must-not-be-stored',
    guardian: { nationalId: '9200', firstName: 'New', lastName: 'Parent', phone: '0500000001',
      emergencyPhone: '0500000002', email: 'newparent@local.test', roles: ['admin'] },
    child: { nationalId: '9201', firstName: 'Twin', lastName: 'One', birthDate: '2022-02-01', gender: 'Male',
      relationType: 'Father', health: { declaration: 'None', injected: true } },
    additionalChildren: [{ nationalId: '9202', firstName: 'Twin', lastName: 'Two', birthDate: '2022-02-01',
      gender: 'Female', relationType: 'Father', health: { declaration: 'None' } }]
  };
  const submitted = await request('POST', '/registration-requests', application);
  assert.equal(submitted.status, 200);
  const stored = await h.db.models.registration_requests.findByPk(submitted.body.requestId);
  const parsed = JSON.parse(stored.data);
  assert.equal(parsed.injectedField, undefined);
  assert.equal(parsed.guardian.roles, undefined);
  assert.equal(parsed.child.health.injected, undefined);
  assert.equal(parsed.child.firstName, 'Twin');

  const missingClass = await request('PUT', `/registration-requests/${submitted.body.requestId}`,
    { status: 'Approved', identityVerified: true, classId: s.classA.classId }, s.adminAcc.token);
  assert.equal(missingClass.body.code, 'class_required');
  assert.equal(await h.db.models.children.count(), 1);
  const approved = await request('PUT', `/registration-requests/${submitted.body.requestId}`, {
    status: 'Approved', identityVerified: true, classId: s.classA.classId, additionalClassIds: [s.classB.classId]
  }, s.adminAcc.token);
  assert.equal(approved.status, 200);
  assert.equal(approved.body.childIds.length, 2);
  assert.equal((await h.db.models.enrollments.findAll({ where: { childId: approved.body.childIds } })).length, 2);
  assert.equal(approved.body.credentials.username, 'newparent@local.test');

  const rejectedApp = { requestedLevel: 'KG1',
    guardian: { nationalId: '9200', firstName: 'New', lastName: 'Parent', phone: '0500000001', emergencyPhone: '0500000002' },
    child: { nationalId: '9203', firstName: 'Rejected', lastName: 'Child', birthDate: '2022-02-01', gender: 'Male',
      relationType: 'Father', health: { declaration: 'None' } } };
  const req2 = await request('POST', '/registration-requests', rejectedApp);
  assert.equal(req2.status, 200);
  const rejected = await request('PUT', `/registration-requests/${req2.body.requestId}`,
    { status: 'Rejected', identityVerified: true, rejectionReason: 'وثائق ناقصة' }, s.secAcc.token);
  assert.equal(rejected.status, 200);
  const parentToken = (await request('POST', '/auth/login', {
    username: approved.body.credentials.username, password: approved.body.credentials.tempPassword
  })).body.token;
  await request('POST', '/auth/password', {
    currentPassword: approved.body.credentials.tempPassword, newPassword: 'NewParentPass9'
  }, parentToken);
  const notifications = await request('GET', '/notifications', undefined, parentToken);
  assert.ok(notifications.body.some((n) => n.type === 'registration_rejected' && n.body.includes('وثائق ناقصة')));
  const tracked = await request('POST', `/registration-requests/${req2.body.requestId}/track`,
    { trackingToken: req2.body.trackingToken });
  assert.equal(tracked.body.rejectionReason, 'وثائق ناقصة');
});

test('attachments XOR, magic bytes, participant authorization and message receipts', async (t) => {
  const h = await harness(t);
  const s = await h.seed();
  const { request } = h;
  const message = await h.op.communicate({ childId: s.childId, receiverUserId: s.teacherAcc.userId,
    text: 'رسالة خاصة من ولي الأمر' }, { userId: s.parentAcc.userId, personId: s.parentPerson, activeRole: 'parent' });
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

  function form(fields) {
    const data = new FormData();
    data.set('file', new Blob([png], { type: 'image/png' }), 'note.png');
    for (const [key, value] of Object.entries(fields)) data.set(key, String(value));
    return data;
  }
  assert.equal((await request('POST', '/attachments', form({ messageId: message.messageId, childId: s.childId,
    attendanceDate: '2026-12-01' }), s.parentAcc.token)).body.code, 'attachment_owner');
  assert.equal((await request('POST', '/attachments', form({ messageId: 'abc' }), s.parentAcc.token)).body.code, 'attachment_owner');
  const bad = new FormData();
  bad.set('file', new Blob([Buffer.from('not a png')], { type: 'image/png' }), 'bad.png');
  bad.set('messageId', String(message.messageId));
  assert.equal((await request('POST', '/attachments', bad, s.parentAcc.token)).body.code, 'file_type');

  const uploaded = await request('POST', '/attachments', form({ messageId: message.messageId }), s.parentAcc.token);
  assert.equal(uploaded.status, 201);
  assert.equal((await request('GET', `/attachments?messageId=${message.messageId}`, undefined, s.teacherAcc.token)).body.length, 1);
  assert.equal((await request('GET', `/attachments/${uploaded.body.attachmentId}`, undefined, s.adminAcc.token)).status, 403);
  assert.equal((await request('GET', `/attachments/${uploaded.body.attachmentId}`)).status, 401);
  const download = await request('GET', `/attachments/${uploaded.body.attachmentId}`, undefined, s.parentAcc.token);
  assert.equal(download.status, 200);
  assert.equal(Buffer.from(download.body).equals(png), true);
  assert.equal((await request('GET', `/attachments?messageId=${message.messageId}&childId=${s.childId}`,
    undefined, s.parentAcc.token)).body.code, 'attachment_owner');

  const list = await request('GET', '/messages', undefined, s.teacherAcc.token);
  assert.equal(list.body[0].senderName, 'parent Test');
  assert.equal(list.body[0].childName, 'Child Test');
  assert.equal((await request('GET', '/messages', undefined, s.adminAcc.token)).body.length, 0);
  const detail = await request('GET', `/messages/${message.messageId}`, undefined, s.teacherAcc.token);
  assert.ok(detail.body.readAt);
  assert.equal((await request('POST', '/messages', { receiverUserId: s.parentAcc.userId,
    text: 'رسالة عامة بلا طفل' }, s.teacherAcc.token)).body.code, 'general_message_scope');
  assert.equal((await request('POST', '/messages', { receiverUserId: s.secAcc.userId,
    text: 'رسالة إدارية' }, s.teacherAcc.token)).status, 200);
});

test('guardian update scope (ISSUE-024), reports date validation and inactive teacher warning exclusion', async (t) => {
  const h = await harness(t);
  const s = await h.seed();
  const { request } = h;

  // Parent & teacher cannot edit guardian data
  assert.equal((await request('PUT', `/parents/${s.parentPerson}`,
    { job: 'Engineer' }, s.parentAcc.token)).status, 403);
  assert.equal((await request('PUT', `/parents/${s.parentPerson}`,
    { job: 'Engineer' }, s.teacherAcc.token)).status, 403);

  // Protected identity/account fields are strictly rejected
  for (const body of [
    { nationalId: '999999999' },
    { email: 'hacked@example.test' },
    { status: 'Inactive' },
    { roles: ['admin'] },
    { personId: 123 }
  ]) {
    const blocked = await request('PUT', `/parents/${s.parentPerson}`, body, s.adminAcc.token);
    assert.equal(blocked.status, 400);
    assert.equal(blocked.body.code, 'forbidden_fields');
  }

  // Secretary & admin can update allowed contact/work fields with audit log
  const secEdit = await request('PUT', `/parents/${s.parentPerson}`, {
    phone: '0591234567', emergencyPhone: '0597654321', workPhone: '022223344',
    job: 'Teacher', workplace: 'School A'
  }, s.secAcc.token);
  assert.equal(secEdit.status, 200);
  assert.equal(secEdit.body.job, 'Teacher');
  assert.equal(secEdit.body.workplace, 'School A');
  assert.equal(secEdit.body.emergencyPhone, '0597654321');
  assert.equal(secEdit.body.person.phone, '0591234567');

  const auditRows = await h.db.models.audit_logs.findAll({ where: { entityType: 'guardian', action: 'update' } });
  assert.equal(auditRows.length, 1);

  // Reports date validation
  assert.equal((await request('GET', '/reports?from=2026-12-01', undefined, s.adminAcc.token)).status, 400);
  assert.equal((await request('GET', '/reports?from=not-a-date&to=2026-12-02', undefined, s.adminAcc.token)).status, 400);
  assert.equal((await request('GET', '/reports?from=2026-12-05&to=2026-12-01', undefined, s.adminAcc.token)).body.code, 'invalid_range');
  assert.equal((await request('GET', '/reports?from=2026-12-01&to=2026-12-05', undefined, s.adminAcc.token)).status, 200);

  // Absence warning skips homeroom teacher whose teacher role is inactive
  await h.db.models.user_roles.update({ status: 'Inactive' }, { where: { userId: s.teacherAcc.userId, role: 'teacher' } });
  for (const day of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
    await h.db.models.academic_calendar.upsert({ academicYearId: s.year.academicYearId, calendarDate: day, isSchoolDay: true });
    await h.op.attendance({ childId: s.childId, attendanceDate: day, status: 'Absent', isExcused: false }, s.actor);
  }
  const notifs = await h.db.models.notifications.findAll({ where: { type: 'absence_warning' } });
  assert.deepEqual(notifs.map((n) => n.recipientUserId), [s.parentAcc.userId]);
});
