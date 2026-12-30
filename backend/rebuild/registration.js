'use strict';

const { Op } = require('sequelize');
const { identity, secret, hashToken } = require('./identity');
const academics = require('./academics');
const { requireOffice } = require('./policy');
const { requireValue: check, requiredText, dateOnly, digits, stamps, today, allowedFields } = require('./validation');

function monthDate(iso, months) {
  const [year, month, day] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return first.toISOString().slice(0, 10);
}
function validateChild(data, asOf = today()) {
  const birthDate = dateOnly(data.birthDate, 'birthDate');
  check(monthDate(birthDate, 44) <= asOf && asOf <= monthDate(birthDate, 60),
    'admission_age', 'Admission age must be from 44 months through the fifth birthday');
  requiredText(data.firstName, 'firstName', 80);
  requiredText(data.lastName, 'lastName', 80);
  check(/^\d+$/.test(digits(data.nationalId)), 'national_id', 'Child national ID is required');
  check(['Male', 'Female'].includes(data.gender), 'gender', 'Male or Female is required');
  if (data.siblingsCount !== undefined) check(Number.isInteger(data.siblingsCount) && data.siblingsCount >= 0,
    'siblings', 'Invalid siblings count');
  return birthDate;
}
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, obj[k]]));
const healthItemKeys = {
  allergies: ['allergyName', 'details', 'severity'],
  diseases: ['diseaseName', 'details', 'relevantToCare'],
  vaccinations: ['vaccineName', 'details', 'vaccinationDate']
};
function sanitizeHealth(data) {
  if (!data || typeof data !== 'object') return data;
  const clean = pick(data, ['declaration', 'generalNotes', 'careNotes', 'surgeryDetails', 'medicineDetails', 'specialNeeds']);
  for (const [list, keys] of Object.entries(healthItemKeys)) {
    if (Array.isArray(data[list])) clean[list] = data[list].map((item) => pick(item, keys));
  }
  return clean;
}
function sanitizeChild(data) {
  const clean = pick(data, ['nationalId', 'firstName', 'secondName', 'thirdName', 'lastName', 'birthDate',
    'birthplace', 'address', 'gender', 'siblingsCount', 'childOrder', 'parentsStatus', 'educationStage', 'relationType']);
  if (data.health !== undefined) clean.health = sanitizeHealth(data.health);
  return clean;
}
const guardianKeys = ['nationalId', 'firstName', 'secondName', 'thirdName', 'lastName',
  'phone', 'emergencyPhone', 'workPhone', 'job', 'workplace', 'email'];
function validateHealth(data) {
  check(data && ['Provided', 'None', 'Unknown'].includes(data.declaration), 'health_declaration', 'Explicit health declaration required');
  for (const [list, key] of [['allergies', 'allergyName'], ['diseases', 'diseaseName'], ['vaccinations', 'vaccineName']]) {
    check(data[list] === undefined || (Array.isArray(data[list]) && data[list].length <= 100),
      'health_list', `Invalid ${list}`);
    for (const item of data[list] || []) {
      requiredText(item[key], key, 150);
      if (item.vaccinationDate) dateOnly(item.vaccinationDate, 'vaccinationDate');
    }
  }
  if (data.declaration === 'None') check(!(data.allergies?.length || data.diseases?.length),
    'health_declaration', 'No-condition declaration conflicts with supplied conditions');
}

function registration(db, options = {}) {
  const m = db.models, ids = identity(db), academic = academics(db);
  const currentDay = options.today || today;
  async function healthInside(childId, data, actor, transaction) {
    validateHealth(data);
    check(await m.children.findByPk(childId, { transaction }), 'not_found', 'Child not found', 404);
    const payload = { declaration: data.declaration, generalNotes: data.generalNotes || null,
      careNotes: data.careNotes || null, surgeryDetails: data.surgeryDetails || null,
      medicineDetails: data.medicineDetails || null, specialNeeds: data.specialNeeds || null,
      reviewedAt: new Date(), updatedAt: new Date() };
    const existing = await m.health_records.findByPk(childId, { transaction });
    if (existing) await existing.update(payload, { transaction });
    else await m.health_records.create({ childId, ...stamps(), ...payload }, { transaction });
    for (const [table, nameKey, optional] of [
      ['allergies', 'allergyName', ['details', 'severity']],
      ['diseases', 'diseaseName', ['details', 'relevantToCare']],
      ['vaccinations', 'vaccineName', ['details', 'vaccinationDate']]
    ]) {
      await m[table].destroy({ where: { childId }, transaction });
      for (const item of data[table] || []) {
        const fields = Object.fromEntries(optional.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]));
        await m[table].create({ childId, [nameKey]: item[nameKey].trim(), ...fields, ...stamps() }, { transaction });
      }
    }
    await academic.audit(actor, existing ? 'update' : 'create', 'health', childId,
      ['declaration', 'careNotes', 'conditions'], transaction);
  }
  async function resolveGuardian(data, verified, actor, transaction) {
    const nationalId = digits(requiredText(data.nationalId, 'guardian.nationalId', 40));
    let p = await m.persons.findOne({ where: { nationalId }, transaction });
    check(verified === true, 'identity_verification_required', 'Administration must verify guardian identity before linking', 409);
    let credentials = null;
    if (!p) p = await ids.person(data, transaction);
    check(p.status === 'Active' && !await m.children.findByPk(p.personId, { transaction }),
      'guardian_identity', 'Guardian must be an active adult');
    let g = await m.guardians.findByPk(p.personId, { transaction });
    if (!g) g = await m.guardians.create({ personId: p.personId,
      emergencyPhone: requiredText(data.emergencyPhone, 'emergencyPhone', 30),
      workPhone: data.workPhone || null, job: data.job || null, workplace: data.workplace || null, ...stamps() }, { transaction });
    check(g.status === 'Active', 'guardian_inactive', 'Guardian profile is inactive', 409);
    const user = await m.users.findOne({ where: { personId: p.personId }, transaction });
    if (user) {
      check(user.status === 'Active', 'guardian_inactive', 'Guardian account is inactive', 409);
      const role = await m.user_roles.findOne({ where: { userId: user.userId, role: 'parent' }, transaction });
      if (!role) await m.user_roles.create({ userId: user.userId, role: 'parent' }, { transaction });
      else check(role.status === 'Active', 'guardian_inactive', 'Parent role was disabled; administrator must reactivate it', 409);
    } else {
      const email = data.email ? String(data.email).trim().toLowerCase() : null;
      if (email) check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'guardian_email', 'Invalid guardian email');
      // Never derive a login or password from the national ID; a random address is
      // used only when the form omits email, and the UI requires the parent's email.
      const login = email || `parent-${secret().slice(0, 16).toLowerCase()}@kg.alittihad.local`;
      credentials = await ids.accountInside(p.personId, { username: login, email: login }, ['parent'], transaction);
    }
    await academic.audit(actor, 'verify_link', 'guardian', p.personId, ['identityVerified'], transaction);
    return { guardianId: p.personId, userId: user?.userId || credentials.userId, credentials };
  }
  async function childInside(data, guardianId, actor, transaction) {
    const birthDate = validateChild(data, currentDay());
    check(await m.guardians.findByPk(guardianId, { transaction }), 'guardian_required', 'Existing guardian required');
    validateHealth(data.health);
    const p = await ids.person(data, transaction);
    await m.children.create({ personId: p.personId, birthDate, gender: data.gender,
      birthplace: data.birthplace || null, address: data.address || null,
      siblingsCount: data.siblingsCount || 0, childOrder: data.childOrder || null,
      parentsStatus: data.parentsStatus || null, educationStage: data.educationStage || null, ...stamps() }, { transaction });
    await m.guardian_children.create({ guardianId, childId: p.personId,
      relationType: requiredText(data.relationType, 'relationType', 30), ...stamps() }, { transaction });
    await healthInside(p.personId, data.health, actor, transaction);
    if (data.classId) await academic.enrollInside({ childId: p.personId, classId: data.classId,
      enrollmentDate: data.enrollmentDate || currentDay() }, actor, transaction);
    await academic.audit(actor, 'create', 'child', p.personId, ['identity', 'guardian', 'health'], transaction);
    return p.personId;
  }
  async function submit(data) {
    check(data && data.child && data.guardian, 'registration', 'Child and guardian details required');
    validateChild(data.child, currentDay());
    validateHealth(data.child.health);
    check(data.additionalChildren === undefined || (Array.isArray(data.additionalChildren) && data.additionalChildren.length <= 10),
      'additional_children', 'Up to ten additional children are supported');
    for (const child of data.additionalChildren || []) {
      validateChild(child, currentDay());
      validateHealth(child.health);
      requiredText(child.relationType, 'relationType', 30);
    }
    const nationalIds = [data.child, ...(data.additionalChildren || [])].map((c) => digits(c.nationalId));
    check(new Set(nationalIds).size === nationalIds.length, 'duplicate_child', 'Each child needs a distinct national ID');
    requiredText(data.guardian.nationalId, 'guardian.nationalId', 40);
    requiredText(data.guardian.firstName, 'guardian.firstName', 80);
    requiredText(data.guardian.lastName, 'guardian.lastName', 80);
    requiredText(data.guardian.phone, 'guardian.phone', 30);
    requiredText(data.guardian.emergencyPhone, 'guardian.emergencyPhone', 30);
    requiredText(data.child.relationType, 'relationType', 30);
    const requestedLevel = requiredText(data.requestedLevel, 'requestedLevel', 40);
    check(JSON.stringify(data).length <= 100000, 'registration_size', 'Registration is too large');
    const trackingToken = secret();
    const result = await db.write(async (transaction) => {
      const pending = await m.registration_requests.findAll({ where: { status: { [Op.in]: ['Pending', 'Approved'] } }, transaction });
      check(!pending.some((r) => {
        const old = JSON.parse(r.data);
        return [old.child, ...(old.additionalChildren || [])].some((c) => nationalIds.includes(digits(c.nationalId)));
      }),
        'duplicate_request', 'A request already exists for this child', 409);
      const payload = { child: sanitizeChild(data.child), guardian: pick(data.guardian, guardianKeys),
        requestedLevel, ...(data.additionalChildren ? { additionalChildren: data.additionalChildren.map(sanitizeChild) } : {}) };
      const row = await m.registration_requests.create({ data: JSON.stringify(payload), requestedLevel,
        trackingTokenHash: hashToken(trackingToken), submittedAt: new Date(), ...stamps() }, { transaction });
      return { requestId: row.requestId, status: row.status };
    });
    // A private tracking receipt is the delivery channel; no email/SMS is claimed.
    return { ...result, trackingToken };
  }
  async function track(requestId, token) {
    check(typeof token === 'string' && token.length >= 32, 'forbidden', 'Private tracking token required', 403);
    const r = await m.registration_requests.findOne({ where: { requestId, trackingTokenHash: hashToken(token) } });
    check(r, 'not_found', 'Request not found', 404);
    return { requestId: r.requestId, status: r.status, reviewedAt: r.reviewedAt, rejectionReason: r.rejectionReason };
  }
  async function review(requestId, data, actor) {
    requireOffice(actor);
    allowedFields(data, ['status', 'rejectionReason', 'identityVerified', 'classId', 'enrollmentDate',
      'classIdsByChild', 'additionalClassIds']);
    check(['Approved', 'Rejected'].includes(data.status), 'status', 'Only Approved or Rejected are valid review outcomes');
    return db.write(async (transaction) => {
      const r = await m.registration_requests.findByPk(requestId, { transaction });
      check(r, 'not_found', 'Request not found', 404);
      check(r.status === 'Pending', 'request_reviewed', 'Request has already been reviewed', 409);
      const submitted = JSON.parse(r.data);
      const reason = data.status === 'Rejected' ? requiredText(data.rejectionReason, 'rejectionReason', 2000) : null;
      let result = {};
      if (data.status === 'Approved') {
        const byChild = data.classIdsByChild && typeof data.classIdsByChild === 'object' ? data.classIdsByChild : {};
        const extras = submitted.additionalChildren || [];
        // Twins/additional children must each receive an explicit class before any write;
        // the first child may be assigned later through the enrollment workflow.
        const classIds = [data.classId, ...extras.map((c, i) =>
          Array.isArray(data.additionalClassIds) ? data.additionalClassIds[i] :
            byChild[digits(c.nationalId)] ?? byChild[String(i)] ?? byChild[String(i + 1)])];
        check(classIds.slice(1).every((id) => id !== undefined && id !== null && id !== ''),
          'class_required', 'Assign a class for every additional child');
        const guardian = await resolveGuardian(submitted.guardian, data.identityVerified, actor, transaction);
        const childId = await childInside({ ...submitted.child, classId: classIds[0],
          enrollmentDate: data.enrollmentDate }, guardian.guardianId, actor, transaction);
        const childIds = [childId];
        for (let i = 0; i < extras.length; i += 1) {
          childIds.push(await childInside({ ...extras[i], classId: classIds[i + 1],
            enrollmentDate: data.enrollmentDate }, guardian.guardianId, actor, transaction));
        }
        result = { childId, childIds, credentials: guardian.credentials };
        await r.update({ approvedChildId: childId }, { transaction });
        await m.notifications.create({ recipientUserId: guardian.userId, type: 'registration_approved',
          title: 'تمت الموافقة على طلب التسجيل', body: 'يمكنك الاطلاع على بيانات طفلك.',
          targetType: 'child', targetId: String(childId), createdAt: new Date() }, { transaction });
      } else if (data.identityVerified === true) {
        const guardianPerson = await m.persons.findOne({ where: { nationalId: digits(submitted.guardian.nationalId) }, transaction });
        const user = guardianPerson && await m.users.findOne({ where: { personId: guardianPerson.personId, status: 'Active' }, transaction });
        const role = user && await m.user_roles.findOne({ where: { userId: user.userId, role: 'parent', status: 'Active' }, transaction });
        if (user && role) await m.notifications.create({ recipientUserId: user.userId, type: 'registration_rejected',
          title: 'رفض طلب التسجيل', body: `تم رفض طلب التسجيل رقم ${r.requestId}. السبب: ${reason}`,
          targetType: 'registration', targetId: String(r.requestId), createdAt: new Date() }, { transaction });
      }
      await r.update({ status: data.status, reviewedAt: new Date(), reviewedByUserId: actor.userId,
        rejectionReason: reason, updatedAt: new Date() }, { transaction });
      await academic.audit(actor, 'review', 'registration', requestId, ['status'], transaction);
      return { requestId: r.requestId, status: r.status, ...result };
    });
  }
  async function addChild(data, actor) {
    requireOffice(actor);
    check(data.guardianId && data.classId, 'required_fields', 'guardianId and classId are required for direct admission');
    return db.write(async (transaction) => ({ childId: await childInside(data, Number(data.guardianId), actor, transaction) }));
  }
  async function updateHealth(childId, data, actor) {
    requireOffice(actor);
    return db.write(async (transaction) => {
      await healthInside(childId, data, actor, transaction);
      return { success: true };
    });
  }
  async function unlink(childId, guardianId, actor) {
    requireOffice(actor);
    return db.write(async (transaction) => {
      const child = await m.children.findByPk(childId, { transaction });
      check(child, 'not_found', 'Child not found', 404);
      const links = await m.guardian_children.findAll({ where: { childId, status: 'Active' }, transaction });
      const link = links.find((l) => l.guardianId === Number(guardianId));
      check(link, 'not_found', 'Link not found', 404);
      check(child.status !== 'Active' || links.length > 1, 'last_guardian', 'An active child must retain a guardian', 409);
      await link.update({ status: 'Inactive', updatedAt: new Date() }, { transaction });
      await academic.audit(actor, 'unlink', 'guardianChild', `${guardianId}:${childId}`, ['status'], transaction);
      return { success: true };
    });
  }
  return { submit, track, review, addChild, healthInside, childInside, resolveGuardian, updateHealth, unlink };
}
module.exports = { registration, validateChild, validateHealth };
