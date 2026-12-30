'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { Op } = require('sequelize');
const { identity } = require('./identity');
const { registration } = require('./registration');
const academics = require('./academics');
const operations = require('./operations');
const { policy, requireOffice, requireAdmin, office } = require('./policy');
const { requireValue: check, allowedFields, requiredText, dateOnly, digits, stamps, today } = require('./validation');

function createApp(db, options = {}) {
  const app = express(), router = express.Router(), m = db.models;
  const auth = identity(db, options), reg = registration(db, options), academic = academics(db);
  const op = operations(db, options), access = policy(db);
  const currentDay = options.today || today;
  app.disable('x-powered-by');
  app.use(helmet());
  const origins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:26044').split(',').map((s) => s.trim());
  app.use(cors({ origin(origin, callback) {
    if (!origin || origins.includes(origin)) callback(null, true);
    else callback(Object.assign(new Error('Origin not allowed'), { status: 403, code: 'cors' }));
  } }));
  app.use(express.json({ limit: '150kb' }));
  const run = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);
  const send = (fn) => run(async (req, res) => res.json(await fn(req)));
  app.get('/api/health', (req, res) => res.json({ status: 'OK', schemaVersion: 1, application: 'kms-rebuild' }));
  router.post('/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false }),
    send((r) => auth.login(r.body.username, r.body.password)));
  router.post('/registration-requests', rateLimit({ windowMs: 3600000, max: 5, standardHeaders: true, legacyHeaders: false }),
    send((r) => reg.submit(r.body)));
  router.post('/registration-requests/:id/track', send((r) => reg.track(r.params.id, r.body.trackingToken)));
  router.use(run(async (req, res, next) => {
    req.actor = await auth.authenticate(req.get('Authorization')?.replace(/^Bearer /, ''));
    next();
  }));
  router.get('/auth/me', send((r) => ({ user: r.actor })));
  router.post('/auth/logout', send(async (r) => { await auth.logout(r.actor); return { success: true }; }));
  router.post('/auth/password', send((r) => auth.changePassword(r.actor, r.body)));
  router.use((req, res, next) => {
    if (req.actor.mustChangePassword) return res.status(403).json({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change temporary password first' });
    next();
  });
  router.post('/auth/role', send((r) => auth.switchRole(r.actor, r.body.role)));

  router.get('/users', send(async (r) => {
    requireAdmin(r.actor);
    const [users, allRoles, allPersons] = await Promise.all([
      m.users.findAll(),
      m.user_roles.findAll({ where: { status: 'Active' } }),
      m.persons.findAll()
    ]);
    const personsById = new Map(allPersons.map((p) => [p.personId, p]));
    const rolesByUser = new Map();
    for (const row of allRoles) {
      if (!rolesByUser.has(row.userId)) rolesByUser.set(row.userId, []);
      rolesByUser.get(row.userId).push(row.role);
    }
    return users.map((u) => {
      const p = personsById.get(u.personId);
      const roles = rolesByUser.get(u.userId) || [];
      return {
        id: u.userId, userId: u.userId, personId: u.personId, username: u.username,
        email: u.email, fullName: [p?.firstName, p?.secondName, p?.thirdName, p?.lastName].filter(Boolean).join(' '),
        phone: p?.phone || null, roleType: roles[0] || null, activeRole: roles[0] || null,
        roles, status: u.status, createdAt: u.createdAt, mustChangePassword: u.mustChangePassword
      };
    });
  }));
  router.post('/users', send((r) => { requireAdmin(r.actor); return auth.createAccount(r.body, r.actor); }));
  router.post('/users/:id/reset-password', send((r) => auth.resetPassword(r.actor, r.params.id)));
  router.put('/users/:id/status', send((r) => auth.setAccountStatus(r.actor, r.params.id, r.body.status)));
  router.put('/users/:id/roles', send((r) => {
    requireAdmin(r.actor);
    allowedFields(r.body, ['roles']);
    const roles = r.body.roles;
    check(Array.isArray(roles) && roles.length && new Set(roles).size === roles.length &&
      roles.every((role) => ['admin', 'secretary', 'teacher', 'parent'].includes(role)), 'roles', 'Invalid roles');
    check(Number(r.params.id) !== r.actor.userId, 'self_roles', 'Ask another administrator to change your own roles', 409);
    return db.write(async (transaction) => {
      const user = await m.users.findByPk(r.params.id, { transaction });
      check(user, 'not_found', 'User not found', 404);
      await auth.assertNotLastAdmin(user, transaction);
      if (roles.includes('teacher')) check((await m.teachers.findByPk(user.personId, { transaction }))?.status === 'Active',
        'teacher_required', 'An active teacher profile is required');
      if (roles.includes('parent')) check((await m.guardians.findByPk(user.personId, { transaction }))?.status === 'Active',
        'guardian_required', 'An active guardian profile is required');
      const oldRoles = await m.user_roles.findAll({ where: { userId: user.userId }, transaction });
      // Retain role/session history while revoking only the removed active role.
      const removed = oldRoles.filter((old) => !roles.includes(old.role));
      for (const old of removed) {
        await m.auth_sessions.update({ revokedAt: new Date() }, { where: { userId: user.userId, activeRole: old.role, revokedAt: null }, transaction });
        await old.update({ status: 'Inactive' }, { transaction });
      }
      for (const role of roles) {
        const existing = oldRoles.find((old) => old.role === role);
        if (existing) await existing.update({ status: 'Active' }, { transaction });
        else await m.user_roles.create({ userId: user.userId, role }, { transaction });
      }
      await academic.audit(r.actor, 'roles', 'user', user.userId, ['roles'], transaction);
      return auth.view(user, null, transaction);
    });
  }));
  router.put('/users/:id', send(async (r) => {
    check(Number(r.params.id) === r.actor.userId, 'forbidden', 'Self profile only', 403);
    allowedFields(r.body, ['phone', 'fullName', ...(r.actor.activeRole === 'admin' ? ['email'] : [])]);
    return db.write(async (transaction) => {
      const p = await m.persons.findByPk(r.actor.personId, { transaction });
      const u = await m.users.findByPk(r.actor.userId, { transaction });
      const changes = [];
      const personPatch = {};
      if (r.body.phone !== undefined) personPatch.phone = requiredText(r.body.phone, 'phone', 30);
      if (r.body.fullName !== undefined) {
        const parts = requiredText(r.body.fullName, 'fullName', 160).split(/\s+/);
        personPatch.firstName = parts[0];
        personPatch.lastName = parts.length > 1 ? parts[parts.length - 1] : '';
        personPatch.secondName = parts.slice(1, -1).join(' ');
        personPatch.thirdName = '';
        check(personPatch.lastName, 'validation', 'fullName needs at least first and last name');
      }
      if (Object.keys(personPatch).length) {
        await p.update({ ...personPatch, updatedAt: new Date() }, { transaction });
        changes.push(...Object.keys(personPatch));
      }
      if (r.body.email !== undefined) {
        check(r.actor.activeRole === 'admin', 'forbidden', 'Only an administrator may change account email', 403);
        const email = requiredText(r.body.email, 'email', 180).toLowerCase();
        check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'email', 'Invalid email address');
        await u.update({ email, updatedAt: new Date() }, { transaction });
        changes.push('email');
      }
      await academic.audit(r.actor, 'update', 'profile', p.personId, changes, transaction);
      return auth.view(u, r.actor.activeRole, transaction);
    });
  }));
  router.get('/registration-requests', send(async (r) => {
    requireOffice(r.actor);
    return (await m.registration_requests.findAll({ order: [['submittedAt', 'DESC']] })).map((row) => {
      const { trackingTokenHash, ...safe } = row.toJSON();
      return { ...safe, data: JSON.parse(safe.data) };
    });
  }));
  router.put('/registration-requests/:id', send((r) => reg.review(r.params.id, r.body, r.actor)));
  router.get('/children', send((r) => access.children(r.actor)));
  router.get('/children/:id', send(async (r) => {
    const rows = await access.children(r.actor);
    const child = rows.find((c) => c.personId === Number(r.params.id));
    check(child, 'forbidden', 'Child is outside your scope', 403);
    return child;
  }));
  router.post('/children', send((r) => reg.addChild(r.body, r.actor)));
  router.put('/children/:id', send((r) => {
    requireOffice(r.actor);
    allowedFields(r.body, ['firstName', 'secondName', 'thirdName', 'lastName', 'birthDate', 'birthplace',
      'address', 'gender', 'siblingsCount', 'childOrder', 'parentsStatus']);
    return db.write(async (transaction) => {
      const child = await m.children.findByPk(r.params.id, { transaction });
      check(child, 'not_found', 'Child not found', 404);
      const person = await m.persons.findByPk(child.personId, { transaction });
      const { firstName, secondName, thirdName, lastName, ...details } = r.body;
      const names = Object.fromEntries(Object.entries({ firstName, secondName, thirdName, lastName }).filter(([, v]) => v !== undefined));
      if (firstName !== undefined) requiredText(firstName, 'firstName', 80);
      if (lastName !== undefined) requiredText(lastName, 'lastName', 80);
      if (details.birthDate !== undefined) require('./registration').validateChild({
        ...person.toJSON(), ...child.toJSON(), ...names, ...details
      });
      await person.update({ ...names, updatedAt: new Date() }, { transaction });
      await child.update({ ...details, updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'update', 'child', child.personId, Object.keys(r.body), transaction);
      return { success: true };
    });
  }));
  router.put('/children/:id/status', send((r) => {
    requireOffice(r.actor);
    check(r.body.status === 'Inactive', 'status', 'Use a new verified enrollment to reactivate an archived child');
    return db.write(async (transaction) => {
      const child = await m.children.findByPk(r.params.id, { transaction });
      check(child, 'not_found', 'Child not found', 404);
      const enrollment = await m.enrollments.findOne({ where: { childId: child.personId, status: 'Active' }, transaction });
      if (enrollment) {
        check(enrollment.enrollmentDate <= currentDay(), 'future_enrollment', 'Cannot archive before enrollment start');
        const nextDay = new Date(`${currentDay()}T00:00:00Z`);
        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        await enrollment.update({ status: 'Ended', endedAt: nextDay.toISOString().slice(0, 10), activeChildId: null, updatedAt: new Date() }, { transaction });
      }
      await child.update({ status: 'Inactive', updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'archive', 'child', child.personId, ['status'], transaction);
      return { success: true };
    });
  }));
  router.get('/children/:id/health', send((r) => access.health(r.actor, Number(r.params.id))));
  router.put('/children/:id/health', send((r) => reg.updateHealth(Number(r.params.id), r.body, r.actor)));
  router.post('/children/:id/enrollment', send((r) => {
    requireOffice(r.actor);
    allowedFields(r.body, ['classId', 'enrollmentDate', 'transfer']);
    return academic.enroll({ ...r.body, childId: Number(r.params.id) }, r.actor);
  }));
  router.delete('/parents/:guardianId/children/:childId', send((r) => reg.unlink(Number(r.params.childId), Number(r.params.guardianId), r.actor)));
  router.get('/parents', send(async (r) => {
    requireOffice(r.actor);
    const [rows, links, allUsers] = await Promise.all([
      m.guardians.findAll(),
      m.guardian_children.findAll({ where: { status: 'Active' } }),
      m.users.findAll()
    ]);
    const personIds = [...new Set([...rows.map((g) => g.personId), ...links.map((l) => l.childId)])];
    const persons = personIds.length
      ? new Map((await m.persons.findAll({ where: { personId: { [Op.in]: personIds } } })).map((p) => [p.personId, p]))
      : new Map();
    const users = new Map(allUsers.map((u) => [u.personId, u]));
    return rows.map((g) => {
      const person = persons.get(g.personId) || null;
      const user = users.get(g.personId);
      return { ...g.toJSON(), person, userId: user?.userId || null, username: user?.username || null,
        email: user?.email || null,
        children: links.filter((l) => l.guardianId === g.personId).map((l) => {
          const p = persons.get(l.childId);
          return { childId: l.childId, firstName: p?.firstName || '', lastName: p?.lastName || '',
            name: [p?.firstName, p?.lastName].filter(Boolean).join(' '), relationType: l.relationType };
        }) };
    });
  }));
  router.put('/parents/:id', send((r) => {
    requireOffice(r.actor);
    allowedFields(r.body, ['firstName', 'secondName', 'thirdName', 'lastName',
      'phone', 'emergencyPhone', 'workPhone', 'job', 'workplace']);
    const guardianId = Number(r.params.id);
    check(Number.isInteger(guardianId) && guardianId > 0, 'validation', 'Invalid guardian id');
    return db.write(async (transaction) => {
      const guardian = await m.guardians.findByPk(guardianId, { transaction });
      check(guardian, 'not_found', 'Guardian not found', 404);
      const person = await m.persons.findByPk(guardianId, { transaction });
      check(person, 'not_found', 'Person not found', 404);
      const personPatch = {};
      const guardianPatch = {};
      if (r.body.firstName !== undefined) personPatch.firstName = requiredText(r.body.firstName, 'firstName', 80);
      if (r.body.secondName !== undefined) {
        check(typeof r.body.secondName === 'string' && r.body.secondName.trim().length <= 80, 'validation', 'secondName too long');
        personPatch.secondName = r.body.secondName.trim();
      }
      if (r.body.thirdName !== undefined) {
        check(typeof r.body.thirdName === 'string' && r.body.thirdName.trim().length <= 80, 'validation', 'thirdName too long');
        personPatch.thirdName = r.body.thirdName.trim();
      }
      if (r.body.lastName !== undefined) personPatch.lastName = requiredText(r.body.lastName, 'lastName', 80);
      if (r.body.phone !== undefined) {
        const phone = r.body.phone === null || r.body.phone === '' ? null : digits(String(r.body.phone).trim());
        check(phone === null || phone.length <= 30, 'validation', 'phone is invalid');
        personPatch.phone = phone;
      }
      if (r.body.emergencyPhone !== undefined) {
        const emergencyPhone = digits(requiredText(String(r.body.emergencyPhone), 'emergencyPhone', 30));
        check(emergencyPhone.length > 0 && emergencyPhone.length <= 30, 'validation', 'emergencyPhone is invalid');
        guardianPatch.emergencyPhone = emergencyPhone;
      }
      if (r.body.workPhone !== undefined) {
        const workPhone = r.body.workPhone === null || r.body.workPhone === '' ? null : digits(String(r.body.workPhone).trim());
        check(workPhone === null || workPhone.length <= 30, 'validation', 'workPhone is invalid');
        guardianPatch.workPhone = workPhone;
      }
      if (r.body.job !== undefined) {
        const job = r.body.job === null || r.body.job === '' ? null : String(r.body.job).trim();
        check(job === null || job.length <= 150, 'validation', 'job too long');
        guardianPatch.job = job;
      }
      if (r.body.workplace !== undefined) {
        const workplace = r.body.workplace === null || r.body.workplace === '' ? null : String(r.body.workplace).trim();
        check(workplace === null || workplace.length <= 200, 'validation', 'workplace too long');
        guardianPatch.workplace = workplace;
      }
      const changed = [...Object.keys(personPatch), ...Object.keys(guardianPatch)];
      if (Object.keys(personPatch).length) await person.update({ ...personPatch, updatedAt: new Date() }, { transaction });
      if (Object.keys(guardianPatch).length) await guardian.update({ ...guardianPatch, updatedAt: new Date() }, { transaction });
      if (changed.length) await academic.audit(r.actor, 'update', 'guardian', guardianId, changed, transaction);
      return { ...guardian.toJSON(), person: person.toJSON() };
    });
  }));
  router.post('/parents', send((r) => {
    requireOffice(r.actor);
    return db.write((transaction) => reg.resolveGuardian(r.body, r.body.identityVerified, r.actor, transaction));
  }));
  router.post('/parents/:id/children', send((r) => {
    requireOffice(r.actor);
    allowedFields(r.body, ['childId', 'relationType', 'identityVerified']);
    check(r.body.identityVerified === true, 'identity_verification_required', 'Verify identity before linking');
    return db.write(async (transaction) => {
      check(await m.guardians.findByPk(r.params.id, { transaction }), 'not_found', 'Guardian not found', 404);
      check(await m.children.findByPk(r.body.childId, { transaction }), 'not_found', 'Child not found', 404);
      const [row, created] = await m.guardian_children.findOrCreate({ where: {
        guardianId: Number(r.params.id), childId: Number(r.body.childId) },
      defaults: { relationType: requiredText(r.body.relationType, 'relationType', 30), ...stamps() }, transaction });
      check(created || row.status === 'Inactive', 'duplicate_link', 'Guardian is already linked', 409);
      if (!created) await row.update({ status: 'Active', relationType: r.body.relationType, updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'link', 'guardianChild', `${row.guardianId}:${row.childId}`, ['relationType'], transaction);
      return row;
    });
  }));
  router.get('/teachers', send(async (r) => {
    requireAdmin(r.actor);
    const rows = await m.teachers.findAll();
    const ids = rows.map((t) => t.personId);
    const persons = ids.length
      ? new Map((await m.persons.findAll({ where: { personId: { [Op.in]: ids } } })).map((p) => [p.personId, p]))
      : new Map();
    return rows.map((teacher) => ({ ...teacher.toJSON(), person: persons.get(teacher.personId) || null }));
  }));
  router.get('/teachers/:id/schedule', send(async (r) => {
    requireAdmin(r.actor);
    return m.class_sessions.findAll({ where: { teacherId: Number(r.params.id), status: 'Active' },
      order: [['weekday', 'ASC'], ['startMinute', 'ASC']] });
  }));
  // Limited directory is explicitly distinct from personnel management.
  router.get('/teacher-options', send(async (r) => {
    const classIds = await access.classIds(r.actor);
    const assignments = await m.homeroom_assignments.findAll({ where: { classId: { [Op.in]: classIds } } });
    const sessions = await m.class_sessions.findAll({ where: { classId: { [Op.in]: classIds }, status: 'Active' } });
    const permitted = new Set([...assignments, ...sessions].map((s) => s.teacherId));
    const teachers = await m.teachers.findAll({ where: { status: 'Active',
      ...(!office(r.actor) ? { personId: { [Op.in]: [...permitted] } } : {}) } });
    return Promise.all(teachers.map(async (t) => {
      const p = await m.persons.findByPk(t.personId);
      return { personId: t.personId, name: [p.firstName, p.secondName, p.thirdName, p.lastName].filter(Boolean).join(' ') };
    }));
  }));
  router.put('/teachers/:id', send((r) => {
    requireAdmin(r.actor);
    allowedFields(r.body, ['qualification', 'specialization']);
    return db.write(async (transaction) => {
      const teacher = await m.teachers.findByPk(r.params.id, { transaction });
      check(teacher, 'not_found', 'Teacher not found', 404);
      await teacher.update({ qualification: requiredText(r.body.qualification, 'qualification', 200),
        specialization: r.body.specialization || null, updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'update', 'teacher', teacher.personId, ['qualification', 'specialization'], transaction);
      return teacher;
    });
  }));
  router.put('/teachers/:id/status', send((r) => {
    requireAdmin(r.actor);
    check(['Active', 'Inactive'].includes(r.body.status), 'status', 'Invalid status');
    return db.write(async (transaction) => {
      const teacher = await m.teachers.findByPk(r.params.id, { transaction });
      check(teacher, 'not_found', 'Teacher not found', 404);
      if (r.body.status === 'Inactive') {
        check(!await m.homeroom_assignments.count({ where: { teacherId: teacher.personId, assignedUntil: null }, transaction }),
          'teacher_assigned', 'End/reassign current homeroom responsibility first', 409);
        check(!await m.class_sessions.count({ where: { teacherId: teacher.personId, status: 'Active' }, transaction }),
          'teacher_scheduled', 'Reassign/archive active scheduled sessions first', 409);
      }
      await teacher.update({ status: r.body.status, updatedAt: new Date() }, { transaction });
      const user = await m.users.findOne({ where: { personId: teacher.personId }, transaction });
      if (user) {
        await m.user_roles.update({ status: r.body.status }, { where: { userId: user.userId, role: 'teacher' }, transaction });
        if (r.body.status === 'Inactive') await m.auth_sessions.update({ revokedAt: new Date() },
          { where: { userId: user.userId, activeRole: 'teacher', revokedAt: null }, transaction });
      }
      await academic.audit(r.actor, 'status', 'teacher', teacher.personId, ['status'], transaction);
      return teacher;
    });
  }));
  router.get('/academic-years', send(async (r) => {
    if (office(r.actor)) return m.academic_years.findAll();
    const classes = await m.classes.findAll({ where: { classId: { [Op.in]: await access.classIds(r.actor) } } });
    return m.academic_years.findAll({ where: { academicYearId: { [Op.in]: [...new Set(classes.map((c) => c.academicYearId))] } } });
  }));
  router.post('/academic-years', send((r) => { requireOffice(r.actor); return academic.year(r.body, r.actor); }));
  const visibleYearIds = async (actor) => [...new Set((await m.classes.findAll({
    where: { classId: { [Op.in]: await access.classIds(actor) } }
  })).map((c) => c.academicYearId))];
  router.get('/academic-terms', send(async (r) => m.academic_terms.findAll({
    ...(office(r.actor) ? {} : { where: { academicYearId: { [Op.in]: await visibleYearIds(r.actor) } } })
  })));
  router.post('/academic-terms', send((r) => { requireOffice(r.actor); return academic.term(r.body, r.actor); }));
  router.get('/calendar/:yearId', send(async (r) => {
    if (!office(r.actor)) check((await visibleYearIds(r.actor)).includes(Number(r.params.yearId)),
      'forbidden', 'Academic year is outside your scope', 403);
    return m.academic_calendar.findAll({ where: { academicYearId: r.params.yearId } });
  }));
  router.put('/calendar/:yearId', send((r) => { requireOffice(r.actor); return academic.calendar(Number(r.params.yearId), r.body.entries, r.actor); }));
  router.get('/classes', send(async (r) => {
    const ids = await access.classIds(r.actor);
    const rows = await m.classes.findAll({ where: { classId: { [Op.in]: ids } } });
    const current = await m.homeroom_assignments.findAll({ where: { classId: { [Op.in]: ids }, assignedUntil: null } });
    const persons = new Map((await m.persons.findAll({ where: {
      personId: { [Op.in]: [...new Set(current.map((a) => a.teacherId))] } } })).map((p) => [p.personId, p]));
    const enrollments = await m.enrollments.findAll({ where: { classId: { [Op.in]: ids }, status: 'Active' } });
    return rows.map((c) => {
      const assignment = current.find((a) => a.classId === c.classId);
      const p = persons.get(assignment?.teacherId);
      return { ...c.toJSON(), teacherId: assignment?.teacherId || null,
        teacherName: p ? [p.firstName, p.lastName].filter(Boolean).join(' ') : '',
        childCount: enrollments.filter((e) => e.classId === c.classId).length };
    });
  }));
  router.get('/classes/:id/children', send(async (r) => {
    check((await access.classIds(r.actor)).includes(Number(r.params.id)), 'forbidden', 'Class is outside your scope', 403);
    return (await access.children(r.actor)).filter((c) => c.classId === Number(r.params.id));
  }));
  router.post('/classes', send((r) => { requireOffice(r.actor); return academic.classroom(r.body, r.actor); }));
  router.put('/classes/:id', send((r) => { requireOffice(r.actor); return academic.classroom(r.body, r.actor, Number(r.params.id)); }));
  router.put('/classes/:id/status', send((r) => {
    requireOffice(r.actor);
    check(['Active', 'Inactive'].includes(r.body.status), 'status', 'Invalid status');
    return db.write(async (transaction) => {
      const c = await m.classes.findByPk(r.params.id, { transaction });
      check(c, 'not_found', 'Class not found', 404);
      if (r.body.status === 'Inactive') {
        check(!await m.enrollments.count({ where: { classId: c.classId, status: 'Active' }, transaction }),
          'class_enrolled', 'Transfer or archive active enrollments before deactivating the class', 409);
        check(!await m.class_sessions.count({ where: { classId: c.classId, status: 'Active' }, transaction }),
          'class_scheduled', 'Archive active weekly sessions before deactivating the class', 409);
      }
      await c.update({ status: r.body.status, updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'status', 'class', c.classId, ['status'], transaction);
      return c;
    });
  }));
  router.post('/classes/:id/homeroom', send((r) => {
    requireOffice(r.actor);
    return academic.homeroom({ ...r.body, classId: Number(r.params.id) }, r.actor);
  }));
  router.get('/enrollments', send(async (r) => m.enrollments.findAll({
    where: { childId: { [Op.in]: await access.childIds(r.actor) } }, order: [['enrollmentDate', 'DESC']]
  })));
  router.get('/subjects', send(async (r) => {
    if (office(r.actor)) return m.subjects.findAll();
    const ids = await access.classIds(r.actor);
    const classes = await m.classes.findAll({ where: { classId: { [Op.in]: ids } } });
    const years = [...new Set(classes.map((c) => c.academicYearId))];
    const [terms, sessions, all] = await Promise.all([
      m.academic_terms.findAll({ where: { academicYearId: { [Op.in]: years }, status: 'Active' } }),
      m.class_sessions.findAll({ where: { classId: { [Op.in]: ids }, status: 'Active' } }),
      m.subjects.findAll({ where: { status: 'Active' } })
    ]);
    const levels = new Set(classes.map((c) => c.level));
    const semesters = new Set(terms.map((t) => t.semester));
    const sessionKeys = new Set(sessions.map((s) => `${s.subjectName}:${s.subjectLevel}:${s.semester}`));
    return all.filter((s) => sessionKeys.has(`${s.subjectName}:${s.level}:${s.semester}`) ||
      (levels.has(s.level) && semesters.has(s.semester)));
  }));
  router.post('/subjects', send((r) => op.subject(r.body, r.actor)));
  router.put('/subjects/status', send((r) => {
    requireOffice(r.actor);
    allowedFields(r.body, ['subjectName', 'level', 'semester', 'status']);
    check(['Active', 'Inactive'].includes(r.body.status), 'status', 'Invalid status');
    return db.write(async (transaction) => {
      const subject = await m.subjects.findOne({ where: { subjectName: r.body.subjectName, level: r.body.level,
        semester: r.body.semester }, transaction });
      check(subject, 'not_found', 'Subject not found', 404);
      if (r.body.status === 'Inactive') check(!await m.class_sessions.count({ where: {
        subjectName: subject.subjectName, subjectLevel: subject.level, semester: subject.semester, status: 'Active'
      }, transaction }), 'subject_scheduled', 'Archive scheduled sessions before the subject', 409);
      await subject.update({ status: r.body.status, updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'status', 'subject', `${subject.subjectName}:${subject.level}:${subject.semester}`, ['status'], transaction);
      return subject;
    });
  }));
  router.get('/sessions', send(async (r) => m.class_sessions.findAll({
    where: { classId: { [Op.in]: await access.classIds(r.actor) }, status: 'Active' },
    order: [['weekday', 'ASC'], ['startMinute', 'ASC']]
  })));
  router.post('/sessions', send((r) => op.schedule(r.body, r.actor)));
  router.put('/sessions/:id', send((r) => op.schedule(r.body, r.actor, Number(r.params.id))));
  router.put('/sessions/:id/status', send((r) => {
    requireOffice(r.actor);
    check(r.body.status === 'Inactive', 'status', 'Use the schedule editor to create or update active sessions');
    return db.write(async (transaction) => {
      const session = await m.class_sessions.findByPk(r.params.id, { transaction });
      check(session, 'not_found', 'Session not found', 404);
      await session.update({ status: 'Inactive', activeClassId: null, activeTeacherId: null, updatedAt: new Date() }, { transaction });
      await academic.audit(r.actor, 'archive', 'session', session.sessionId, ['status'], transaction);
      return { success: true };
    });
  }));
  router.get('/attendance', send(async (r) => m.child_attendance.findAll({
    where: { childId: { [Op.in]: await access.childIds(r.actor) } }, order: [['attendanceDate', 'DESC']]
  })));
  router.get('/attendance/range', send(async (r) => {
    check(r.query.from && r.query.to, 'validation', 'from and to are required');
    const from = dateOnly(r.query.from, 'from'), to = dateOnly(r.query.to, 'to');
    check(from <= to, 'invalid_range', 'from must not exceed to');
    return m.child_attendance.findAll({ where: { childId: { [Op.in]: await access.childIds(r.actor) },
      attendanceDate: { [Op.between]: [from, to] } }, order: [['attendanceDate', 'ASC']] });
  }));
  router.get('/attendance/absence-days', send(async (r) => {
    check(r.query.childId, 'validation', 'childId is required');
    const childId = Number(r.query.childId);
    await access.child(r.actor, childId);
    const where = { childId, status: 'Absent', ...(r.query.from && r.query.to ?
      { attendanceDate: { [Op.between]: [dateOnly(r.query.from, 'from'), dateOnly(r.query.to, 'to')] } } : {}) };
    return (await m.child_attendance.findAll({ where, order: [['attendanceDate', 'ASC']] }))
      .map((row) => ({ childId, attendanceDate: row.attendanceDate, status: row.status,
        isExcused: row.isExcused, excuse: row.excuse }));
  }));
  router.post('/attendance', send((r) => op.attendance(r.body, r.actor)));
  router.get('/teacher-attendance', send(async (r) => {
    check(['admin', 'teacher'].includes(r.actor.activeRole), 'forbidden', 'Teacher attendance access denied', 403);
    return m.teacher_attendance.findAll({ where: r.actor.activeRole === 'teacher' ? { teacherId: r.actor.personId } : {},
      order: [['attendanceDate', 'DESC']] });
  }));
  router.post('/teacher-attendance', send((r) => op.attendance(r.body, r.actor, true)));
  for (const [path, note] of [['messages', false], ['notes', true]]) {
    router.get(`/${path}`, send((r) => op.enrichConversations(r.actor, note)));
    router.post(`/${path}`, send((r) => {
      allowedFields(r.body, note ? ['childId', 'receiverUserId', 'noteText', 'noteCategory'] :
        ['childId', 'receiverUserId', 'text', 'subject', 'replyToMessageId']);
      return op.communicate(r.body, r.actor, note);
    }));
    router.get(`/${path}/:id`, send(async (r) => {
      const record = await access.privateRecord(r.actor, await m[path].findByPk(r.params.id));
      let reply = null;
      if (!note && record.replyToMessageId) {
        reply = await access.privateRecord(r.actor, await m.messages.findByPk(record.replyToMessageId));
        check(record.childId === reply.childId &&
          [record.senderUserId, record.receiverUserId].sort().join(':') === [reply.senderUserId, reply.receiverUserId].sort().join(':'),
        'reply_context', 'Invalid reply reference', 403);
      }
      if (!note && record.receiverUserId === r.actor.userId && !record.readAt) {
        await record.update({ readAt: new Date() });
      }
      const enriched = (await op.enrichConversations(r.actor, note)).find((row) =>
        row[note ? 'noteId' : 'messageId'] === record[note ? 'noteId' : 'messageId']);
      return { ...(enriched || record.toJSON()), ...(reply ? { reply: reply.toJSON() } : {}) };
    }));
  }
  router.get('/contacts', send(async (r) => {
    // Only minimal contact information; neither account-management data nor PII.
    const ids = await access.childIds(r.actor);
    const links = await m.guardian_children.findAll({ where: { childId: { [Op.in]: ids }, status: 'Active' } });
    const classIds = await access.classIds(r.actor);
    const teachers = await m.class_sessions.findAll({ where: { classId: { [Op.in]: classIds }, status: 'Active' } });
    const responsible = await m.homeroom_assignments.findAll({ where: { classId: { [Op.in]: classIds }, assignedUntil: null } });
    const personIds = [...new Set([...links.map((x) => x.guardianId), ...teachers.map((x) => x.teacherId), ...responsible.map((x) => x.teacherId)])];
    const officeIds = (await m.user_roles.findAll({ where: { role: { [Op.in]: ['admin', 'secretary'] }, status: 'Active' } })).map((r) => r.userId);
    const rows = await m.users.findAll({ where: { status: 'Active', [Op.or]: [
      { personId: { [Op.in]: personIds } }, { userId: { [Op.in]: officeIds } }
    ] } });
    const userIds = rows.filter((u) => u.userId !== r.actor.userId).map((u) => u.userId);
    const contactPersonIds = rows.filter((u) => u.userId !== r.actor.userId).map((u) => u.personId);
    const [contactPersons, contactRoles] = await Promise.all([
      contactPersonIds.length ? m.persons.findAll({ where: { personId: { [Op.in]: contactPersonIds } } }) : [],
      userIds.length ? m.user_roles.findAll({ where: { userId: { [Op.in]: userIds }, status: 'Active' } }) : []
    ]);
    const contactPersonsById = new Map(contactPersons.map((p) => [p.personId, p]));
    const contactRolesByUser = new Map();
    for (const x of contactRoles) {
      if (!contactRolesByUser.has(x.userId)) contactRolesByUser.set(x.userId, []);
      contactRolesByUser.get(x.userId).push(x.role);
    }
    return rows.filter((u) => u.userId !== r.actor.userId).map((u) => {
      const p = contactPersonsById.get(u.personId);
      return { userId: u.userId, fullName: [p?.firstName, p?.lastName].filter(Boolean).join(' '),
        roles: contactRolesByUser.get(u.userId) || [] };
    });
  }));
  router.get('/notifications', send((r) => op.notifications(r.actor)));
  router.put('/notifications/:id/read', send(async (r) => {
    const permitted = (await op.notifications(r.actor)).some((n) => n.notificationId === Number(r.params.id));
    check(permitted, 'forbidden', 'Notification access denied', 403);
    await m.notifications.update({ readAt: new Date() }, { where: { notificationId: r.params.id, recipientUserId: r.actor.userId } });
    return { success: true };
  }));
  router.get('/reports', send(async (r) => {
    const hasFrom = r.query.from !== undefined && r.query.from !== '';
    const hasTo = r.query.to !== undefined && r.query.to !== '';
    check(hasFrom === hasTo, 'validation', 'Provide both from and to dates');
    let rangeFilter = {};
    if (hasFrom && hasTo) {
      const from = dateOnly(r.query.from, 'from');
      const to = dateOnly(r.query.to, 'to');
      check(from <= to, 'invalid_range', 'from must not exceed to');
      rangeFilter = { attendanceDate: { [Op.between]: [from, to] } };
    }
    const children = await access.children(r.actor);
    const attendance = children.length
      ? await m.child_attendance.findAll({ where: { childId: { [Op.in]: children.map((c) => c.personId) }, ...rangeFilter } })
      : [];
    return { generatedAt: new Date(), children: children.map((c) => ({ childId: c.personId, name: c.name,
      className: c.class?.className || '', present: attendance.filter((a) => a.childId === c.personId && a.status === 'Present').length,
      absent: attendance.filter((a) => a.childId === c.personId && a.status === 'Absent').length,
      excused: attendance.filter((a) => a.childId === c.personId && a.status === 'Absent' && a.isExcused).length,
      unexcused: attendance.filter((a) => a.childId === c.personId && a.status === 'Absent' && !a.isExcused).length })),
    notes: await op.enrichConversations(r.actor, true) };
  }));
  const policies = {
    admissionMinMonths: 44, admissionMaxMonths: 60, absenceWarningDays: 4,
    allowedAttachmentTypes: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'],
    maxUploadBytes: Number(process.env.KMS_UPLOAD_MAX_BYTES) || 5 * 1024 * 1024,
    sessionHours: (options.sessionMs || 7 * 24 * 60 * 60 * 1000) / (60 * 60 * 1000),
    smsAlerts: false, automaticBackup: false
  };
  const settingsPayload = async (transaction) => {
    const setting = await m.settings.findByPk('notifications.inApp', { transaction });
    return { inAppNotifications: setting ? setting.value !== 'false' : true, policies };
  };
  router.get('/settings', send(() => settingsPayload()));
  router.put('/settings', send(async (r) => {
    requireAdmin(r.actor);
    allowedFields(r.body, ['inAppNotifications']);
    check(typeof r.body.inAppNotifications === 'boolean', 'validation', 'inAppNotifications must be a boolean');
    return db.write(async (transaction) => {
      const key = 'notifications.inApp';
      const value = String(r.body.inAppNotifications);
      const existing = await m.settings.findByPk(key, { transaction });
      if (existing) await existing.update({ value, updatedAt: new Date() }, { transaction });
      else await m.settings.create({ key, value, ...stamps() }, { transaction });
      await academic.audit(r.actor, 'update', 'settings', key, ['notifications.inApp'], transaction);
      return settingsPayload(transaction);
    });
  }));
  router.get('/audit', send(async (r) => {
    requireOffice(r.actor);
    return m.audit_logs.findAll({ where: r.actor.activeRole === 'secretary' ? {
      entityType: { [Op.notIn]: ['user', 'teacher', 'teacherAttendance', 'profile'] }
    } : {}, limit: 500, order: [['occurredAt', 'DESC']] });
  }));
  router.get('/dashboard', send(async (r) => ({
    children: (await access.childIds(r.actor)).length, classes: (await access.classIds(r.actor)).length,
    ...(office(r.actor) ? { pendingRequests: await m.registration_requests.count({ where: { status: 'Pending' } }) } : {})
  })));
  router.get('/dashboard/stats', send(async (r) => {
    const ids = await access.childIds(r.actor);
    const classes = await m.classes.findAll({ where: { classId: { [Op.in]: await access.classIds(r.actor) } } });
    const enrollments = await m.enrollments.findAll({ where: { childId: { [Op.in]: ids }, status: 'Active' } });
    const day = currentDay();
    const start = new Date(`${day}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - 6);
    const since = start.toISOString().slice(0, 10);
    const attendance = await m.child_attendance.findAll({ where: {
      childId: { [Op.in]: ids }, attendanceDate: { [Op.between]: [since, day] }
    } });
    const summary = (date) => {
      const rows = attendance.filter((row) => row.attendanceDate === date);
      const present = rows.filter((row) => row.status === 'Present').length;
      return { total: rows.length, present,
        absent: rows.filter((row) => row.status === 'Absent').length, late: 0,
        excused: rows.filter((row) => row.status === 'Absent' && row.isExcused).length,
        rate: rows.length ? Math.round((present / rows.length) * 100) : 0 };
    };
    const last7 = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${since}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      const iso = date.toISOString().slice(0, 10);
      return { date: iso, day: iso, ...summary(iso) };
    });
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const sessions = await m.class_sessions.findAll({ where: {
      classId: { [Op.in]: classes.map((c) => c.classId) }, status: 'Active'
    } });
    const ownMessages = { [Op.or]: [{ senderUserId: r.actor.userId }, { receiverUserId: r.actor.userId }] };
    const ownNotes = { [Op.or]: [{ senderUserId: r.actor.userId }, { receiverUserId: r.actor.userId }] };
    const unreadMessages = await m.messages.count({ where: { receiverUserId: r.actor.userId, readAt: null } });
    const pendingRegistrations = office(r.actor) ?
      await m.registration_requests.count({ where: { status: 'Pending' } }) : 0;
    return {
      totalChildren: ids.length, totalClasses: classes.length,
      pendingRegistrations, unreadMessages,
      childrenPerClass: classes.map((c) => ({ classID: c.classId, className: c.className,
        count: enrollments.filter((e) => e.classId === c.classId).length })),
      generatedAt: new Date(),
      children: { total: ids.length, withoutSection: ids.length - enrollments.length,
        byClass: classes.map((c) => ({ classID: c.classId, className: c.className,
          name: c.className, count: enrollments.filter((e) => e.classId === c.classId).length })) },
      teachers: { total: r.actor.activeRole === 'admin' ? await m.teachers.count({ where: { status: 'Active' } }) : 0 },
      registrationRequests: { pending: pendingRegistrations },
      attendanceToday: summary(day), attendanceLast7Days: last7,
      sessions: { today: sessions.filter((session) => session.weekday === weekday).length,
        upcoming: sessions.length },
      notes: { total: await m.notes.count({ where: ownNotes }) },
      messages: { total: await m.messages.count({ where: ownMessages }), unread: unreadMessages }
    };
  }));
  const activityLabels = {
    create: 'إنشاء', update: 'تحديث', review: 'مراجعة', enroll: 'تسجيل', transfer: 'نقل', assign: 'تعيين',
    archive: 'أرشفة', status: 'تغيير حالة', link: 'ربط', unlink: 'فك ربط', password_change: 'تغيير كلمة مرور',
    reset_password: 'إعادة تعيين كلمة مرور', verify_link: 'تحقق وربط'
  };
  const entityLabels = {
    child: 'طفل', guardian: 'ولي أمر', guardianChild: 'ربط ولي', health: 'صحة الطفل',
    registration: 'طلب تسجيل', class: 'صف', enrollment: 'تسجيل في صف', homeroom: 'مسؤولية صف',
    session: 'حصة', subject: 'مادة', academicYear: 'سنة دراسية', academicTerm: 'فصل دراسي',
    academicCalendar: 'تقويم', user: 'حساب', teacher: 'معلمة', teacherAttendance: 'حضور معلمة',
    childAttendance: 'حضور طفل', profile: 'ملف شخصي'
  };
  router.get('/dashboard/activity', send(async (r) => {
    if (!office(r.actor)) {
      return (await op.notifications(r.actor)).slice(0, 12).map((n) => ({ type: n.type, text: n.title, time: n.createdAt }));
    }
    const rows = await m.audit_logs.findAll({ where: r.actor.activeRole === 'secretary' ? {
      entityType: { [Op.notIn]: ['user', 'teacher', 'teacherAttendance', 'profile'] }
    } : {}, limit: 12, order: [['occurredAt', 'DESC']] });
    return rows.map((a) => ({ type: a.entityType,
      text: `${activityLabels[a.action] || a.action} ${entityLabels[a.entityType] || a.entityType}`,
      time: a.occurredAt }));
  }));
  require('./attachments')(router, { db, access, run, send, options });
  app.use('/api', router);
  app.use((req, res) => res.status(404).json({ code: 'not_found', message: 'Endpoint not found' }));
  app.use((err, req, res, next) => {
    const constraint = ['SequelizeUniqueConstraintError', 'SequelizeForeignKeyConstraintError'].includes(err.name);
    const status = err.status || (constraint ? 409 : err.name === 'SequelizeValidationError' ? 400 : err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
    res.status(status).json({ code: err.code || (constraint ? 'constraint_conflict' : 'server_error'),
      message: status >= 500 ? 'Server error' : constraint ? 'Data conflicts with an existing record or relationship' : err.message });
  });
  return app;
}
module.exports = { createApp };
