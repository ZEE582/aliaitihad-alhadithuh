'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { testDatabase } = require('./helpers');
const { createApp } = require('../app');
const { identity } = require('../identity');

test('HTTP role enforcement, forced password change, account isolation and durable logout', async (t) => {
  const db = await testDatabase(t), service = identity(db);
  const created = await service.createAccount({ nationalId: '800', firstName: 'Secretary', lastName: 'Test',
    roles: ['secretary'], username: 'secretary@local.test', email: 'secretary@local.test' });
  const app = createApp(db, { uploadDirectory: path.join(path.dirname(db.storage), 'files') });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  let token;
  async function request(method, endpoint, body) {
    const response = await fetch(`${base}${endpoint}`, { method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  }
  assert.equal((await request('GET', '/children')).status, 401);
  const login = await request('POST', '/auth/login', { username: created.username, password: created.tempPassword });
  assert.equal(login.status, 200);
  token = login.body.token;
  assert.equal((await request('GET', '/children')).body.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal((await request('POST', '/auth/password', {
    currentPassword: created.tempPassword, newPassword: 'UpdatedPassword123'
  })).status, 200);
  for (const endpoint of ['/users', '/teachers', '/teacher-attendance']) {
    assert.equal((await request('GET', endpoint)).status, 403, endpoint);
  }
  assert.equal((await request('GET', '/teacher-options')).status, 200);
  assert.equal((await request('PUT', `/users/${created.userId}`, { personId: 5, roles: ['admin'] })).status, 400);
  assert.equal((await request('POST', '/auth/role', { role: 'admin' })).status, 403);
  const year = await request('POST', '/academic-years', { yearName: 'Test', startDate: '2026-01-01', endDate: '2026-12-31' });
  assert.equal(year.status, 200);
  assert.equal((await request('POST', '/classes', { academicYearId: year.body.academicYearId,
    className: 'A', level: 'KG1', capacity: 10 })).status, 200);
  assert.equal((await request('POST', '/auth/logout')).status, 200);
  assert.equal((await request('GET', '/auth/me')).status, 401);
});
