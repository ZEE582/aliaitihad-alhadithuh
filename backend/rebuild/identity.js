'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { requireValue: check, fail, requiredText, digits, stamps, allowedFields, today } = require('./validation');
const academicService = require('./academics');

const hashToken = (value) => crypto.createHash('sha256').update(value).digest('hex');
const secret = () => crypto.randomBytes(32).toString('base64url');
const passwordStrength = (value) => typeof value === 'string' && value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
const requireAdminCheck = (actor) => check(actor.activeRole === 'admin', 'forbidden', 'Admin required', 403);

function identity(db, options = {}) {
  const m = db.models;
  const now = options.now || (() => new Date());
  const sessionMs = options.sessionMs || 7 * 24 * 60 * 60 * 1000;
  const audit = academicService(db).audit;

  async function person(data, transaction) {
    const nationalId = digits(requiredText(data.nationalId, 'nationalId', 40));
    check(/^\d+$/.test(nationalId), 'national_id', 'National ID must contain digits');
    return m.persons.create({ nationalId,
      firstName: requiredText(data.firstName, 'firstName', 80),
      secondName: data.secondName || '', thirdName: data.thirdName || '',
      lastName: requiredText(data.lastName, 'lastName', 80),
      phone: data.phone ? digits(data.phone) : null, ...stamps() }, { transaction });
  }

  async function accountInside(personId, data, roles, transaction) {
    check(!await m.children.findByPk(personId, { transaction }), 'child_account', 'Children cannot have user accounts');
    check(Array.isArray(roles) && roles.length && new Set(roles).size === roles.length &&
      roles.every((r) => ['admin', 'secretary', 'teacher', 'parent'].includes(r)), 'roles', 'Invalid roles');
    if (roles.includes('teacher')) check(await m.teachers.findByPk(personId, { transaction }), 'teacher_required', 'Teacher profile required');
    if (roles.includes('parent')) check(await m.guardians.findByPk(personId, { transaction }), 'guardian_required', 'Guardian profile required');
    const tempPassword = `K${secret().slice(0, 20)}9`;
    const email = requiredText(data.email, 'email', 180).toLowerCase();
    check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'email', 'Invalid email address');
    const user = await m.users.create({ personId,
      username: requiredText(data.username, 'username', 180).toLowerCase(),
      email,
      passwordHash: await bcrypt.hash(tempPassword, 12), mustChangePassword: true, ...stamps() }, { transaction });
    for (const role of roles) await m.user_roles.create({ userId: user.userId, role }, { transaction });
    return { userId: user.userId, username: user.username, tempPassword };
  }

  async function createAccount(data, actor) {
    return db.write(async (transaction) => {
      const p = data.personId ? await m.persons.findByPk(data.personId, { transaction }) : await person(data, transaction);
      check(p && p.status === 'Active', 'person_not_found', 'Active person required');
      if (data.roles?.includes('teacher') && !await m.teachers.findByPk(p.personId, { transaction })) {
        await m.teachers.create({ personId: p.personId,
          qualification: requiredText(data.qualification, 'qualification', 200),
          specialization: data.specialization || null, ...stamps() }, { transaction });
        for (const subject of await m.subjects.findAll({ where: { status: 'Active' }, transaction })) {
          await m.teacher_subjects.create({ teacherId: p.personId, subjectName: subject.subjectName,
            level: subject.level, semester: subject.semester }, { transaction });
        }
      }
      if (data.roles?.includes('parent') && !await m.guardians.findByPk(p.personId, { transaction })) {
        await m.guardians.create({ personId: p.personId,
          emergencyPhone: requiredText(data.emergencyPhone, 'emergencyPhone', 30), ...stamps() }, { transaction });
      }
      const result = await accountInside(p.personId, data, data.roles, transaction);
      await audit(actor, 'create', 'user', result.userId, ['personId', 'roles'], transaction);
      return result;
    });
  }

  async function view(user, activeRole, transaction) {
    const p = await m.persons.findByPk(user.personId, { transaction });
    const roles = (await m.user_roles.findAll({ where: { userId: user.userId, status: 'Active' }, transaction })).map((r) => r.role);
    return { id: user.userId, userId: user.userId, personId: user.personId, username: user.username,
      email: user.email, fullName: [p.firstName, p.secondName, p.thirdName, p.lastName].filter(Boolean).join(' '),
      phone: p.phone, roleType: activeRole, activeRole, roles, status: user.status,
      createdAt: user.createdAt, mustChangePassword: user.mustChangePassword };
  }

  async function login(username, password) {
    check(typeof username === 'string' && typeof password === 'string', 'credentials', 'Username and password required');
    const result = await db.write(async (transaction) => {
      const user = await m.users.findOne({ where: { [Op.or]: [
        { username: username.trim().toLowerCase() }, { email: username.trim().toLowerCase() }
      ] }, transaction });
      if (!user) return { error: [401, 'invalid_credentials', 'Invalid credentials'] };
      const p = await m.persons.findByPk(user.personId, { transaction });
      if (user.status !== 'Active' || p.status !== 'Active') return { error: [401, 'invalid_credentials', 'Invalid credentials'] };
      const instant = now();
      if (user.lockedUntil && new Date(user.lockedUntil) > instant) return { error: [423, 'account_locked', 'Account locked for 15 minutes'] };
      const previous = user.lockedUntil ? 0 : user.failedAttempts;
      if (!await bcrypt.compare(password, user.passwordHash)) {
        const failedAttempts = previous + 1;
        await user.update({ failedAttempts, lockedUntil: failedAttempts >= 10 ? new Date(+instant + 15 * 60 * 1000) : null,
          updatedAt: instant }, { transaction });
        return { error: failedAttempts >= 10 ? [423, 'account_locked', 'Account locked for 15 minutes'] :
          [401, 'invalid_credentials', 'Invalid credentials'] };
      }
      await user.update({ failedAttempts: 0, lockedUntil: null, updatedAt: instant }, { transaction });
      const roles = await m.user_roles.findAll({ where: { userId: user.userId, status: 'Active' }, order: [['role', 'ASC']], transaction });
      check(roles.length, 'role_missing', 'No assigned role', 403);
      const activeRole = roles[0].role;
      const token = secret();
      await m.auth_sessions.create({ userId: user.userId, tokenHash: hashToken(token), activeRole,
        expiresAt: new Date(+instant + sessionMs), createdAt: instant }, { transaction });
      return { token, user: await view(user, activeRole, transaction) };
    });
    if (result.error) fail(...result.error);
    return result;
  }

  async function authenticate(token, transaction) {
    check(typeof token === 'string' && token.length >= 32, 'unauthorized', 'Authentication required', 401);
    const session = await m.auth_sessions.findOne({ where: { tokenHash: hashToken(token) }, transaction });
    check(session && !session.revokedAt && new Date(session.expiresAt) > now(), 'unauthorized', 'Session expired or revoked', 401);
    const user = await m.users.findByPk(session.userId, { transaction });
    const p = user && await m.persons.findByPk(user.personId, { transaction });
    check(user?.status === 'Active' && p?.status === 'Active', 'unauthorized', 'Inactive account', 401);
    check(await m.user_roles.findOne({ where: { userId: user.userId, role: session.activeRole, status: 'Active' }, transaction }),
      'unauthorized', 'Role revoked', 401);
    if (session.activeRole === 'teacher') check((await m.teachers.findByPk(p.personId, { transaction }))?.status === 'Active', 'unauthorized', 'Inactive teacher role', 401);
    if (session.activeRole === 'parent') check((await m.guardians.findByPk(p.personId, { transaction }))?.status === 'Active', 'unauthorized', 'Inactive parent role', 401);
    return { ...await view(user, session.activeRole, transaction), sessionId: session.sessionId };
  }
  async function logout(actor) {
    await db.write((transaction) => m.auth_sessions.update({ revokedAt: now() },
      { where: { sessionId: actor.sessionId }, transaction }));
  }
  async function switchRole(actor, role) {
    return db.write(async (transaction) => {
      check(await m.user_roles.findOne({ where: { userId: actor.userId, role, status: 'Active' }, transaction }),
        'forbidden', 'Role is not assigned to this account', 403);
      const profile = role === 'teacher' ? m.teachers : role === 'parent' ? m.guardians : null;
      if (profile) check((await profile.findByPk(actor.personId, { transaction }))?.status === 'Active',
        'forbidden', 'Role profile is inactive', 403);
      await m.auth_sessions.update({ activeRole: role }, { where: { sessionId: actor.sessionId, revokedAt: null }, transaction });
      return view(await m.users.findByPk(actor.userId, { transaction }), role, transaction);
    });
  }
  async function changePassword(actor, data) {
    allowedFields(data, ['currentPassword', 'newPassword']);
    check(passwordStrength(data.newPassword), 'password_requirements', 'Password needs 8 characters, a letter and a digit');
    return db.write(async (transaction) => {
      const user = await m.users.findByPk(actor.userId, { transaction });
      check(typeof data.currentPassword === 'string' && await bcrypt.compare(data.currentPassword, user.passwordHash),
        'current_password', 'Current password is incorrect', 403);
      check(!await bcrypt.compare(data.newPassword, user.passwordHash), 'password_unchanged', 'New password must differ');
      await user.update({ passwordHash: await bcrypt.hash(data.newPassword, 12), mustChangePassword: false,
        failedAttempts: 0, lockedUntil: null, updatedAt: now() }, { transaction });
      await m.auth_sessions.update({ revokedAt: now() },
        { where: { userId: actor.userId, sessionId: { [Op.ne]: actor.sessionId }, revokedAt: null }, transaction });
      await audit(actor, 'password_change', 'user', actor.userId, [], transaction);
      return view(user, actor.activeRole, transaction);
    });
  }
  async function assertNotLastAdmin(user, transaction) {
    const isAdmin = await m.user_roles.findOne({ where: { userId: user.userId, role: 'admin', status: 'Active' }, transaction });
    if (!isAdmin) return;
    const admins = await m.user_roles.findAll({ where: { role: 'admin', status: 'Active' }, transaction });
    let activeCount = 0;
    for (const role of admins) {
      const candidate = await m.users.findByPk(role.userId, { transaction });
      const person = candidate && await m.persons.findByPk(candidate.personId, { transaction });
      if (candidate?.status === 'Active' && person?.status === 'Active') activeCount += 1;
    }
    check(activeCount > 1, 'last_admin', 'The last active administrator cannot be disabled or demoted', 409);
  }
  async function setAccountStatus(actor, userId, status) {
    check(actor.activeRole === 'admin', 'forbidden', 'Admin required', 403);
    check(['Active', 'Inactive'].includes(status), 'validation', 'Invalid status');
    check(Number(userId) !== actor.userId, 'self_disable', 'Cannot disable your own administration session');
    return db.write(async (transaction) => {
      const user = await m.users.findByPk(userId, { transaction });
      check(user, 'not_found', 'User not found', 404);
      if (status === 'Inactive') await assertNotLastAdmin(user, transaction);
      await user.update({ status, updatedAt: now() }, { transaction });
      if (status === 'Inactive') await m.auth_sessions.update({ revokedAt: now() }, { where: { userId, revokedAt: null }, transaction });
      await audit(actor, 'status', 'user', userId, ['status'], transaction);
      return { success: true };
    });
  }
  async function resetPassword(actor, userId) {
    requireAdminCheck(actor);
    return db.write(async (transaction) => {
      const user = await m.users.findByPk(userId, { transaction });
      check(user, 'not_found', 'User not found', 404);
      const tempPassword = `K${secret().slice(0, 20)}9`;
      await user.update({ passwordHash: await bcrypt.hash(tempPassword, 12), mustChangePassword: true,
        failedAttempts: 0, lockedUntil: null, updatedAt: now() }, { transaction });
      await m.auth_sessions.update({ revokedAt: now() }, { where: { userId, revokedAt: null }, transaction });
      await audit(actor, 'reset_password', 'user', userId, ['passwordHash'], transaction);
      return { userId: user.userId, username: user.username, tempPassword };
    });
  }
  return { person, accountInside, createAccount, login, authenticate, logout, switchRole,
    changePassword, setAccountStatus, resetPassword, assertNotLastAdmin, view };
}
module.exports = { identity, hashToken, secret, passwordStrength };
