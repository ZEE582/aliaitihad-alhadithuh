'use strict';

const { Op } = require('sequelize');
const { requireValue: check, today } = require('./validation');

const admin = (actor) => actor.activeRole === 'admin';
const office = (actor) => ['admin', 'secretary'].includes(actor.activeRole);
const requireOffice = (actor) => check(office(actor), 'forbidden', 'Administration access required', 403);
const requireAdmin = (actor) => check(admin(actor), 'forbidden', 'Admin access required', 403);

function policy(db) {
  const m = db.models;
  async function classIds(actor, transaction, homeroomOnly = false, day = today()) {
    if (office(actor)) return (await m.classes.findAll({ attributes: ['classId'], transaction })).map((c) => c.classId);
    if (actor.activeRole === 'teacher') {
      const homerooms = await m.homeroom_assignments.findAll({ where: { teacherId: actor.personId,
        assignedFrom: { [Op.lte]: day }, [Op.or]: [{ assignedUntil: null }, { assignedUntil: { [Op.gt]: day } }] }, transaction });
      let teaching = [];
      if (!homeroomOnly) {
        // Teaching scope is bounded to the calendar day's active academic year and term,
        // not to every historical session of the teacher.
        const terms = await m.academic_terms.findAll({ where: { status: 'Active',
          startDate: { [Op.lte]: day }, endDate: { [Op.gte]: day } }, transaction });
        const activeYears = await m.academic_years.findAll({ where: { status: 'Active',
          startDate: { [Op.lte]: day }, endDate: { [Op.gte]: day } }, transaction });
        const currentYearIds = new Set(activeYears.map((y) => y.academicYearId));
        const pairs = terms.filter((t) => currentYearIds.has(t.academicYearId))
          .map((t) => ({ academicYearId: t.academicYearId, semester: t.semester }));
        if (pairs.length) teaching = await m.class_sessions.findAll({
          where: { teacherId: actor.personId, status: 'Active', [Op.or]: pairs }, transaction });
      }
      return [...new Set([...homerooms, ...teaching].map((r) => r.classId))];
    }
    const ids = await childIds(actor, transaction, day);
    return [...new Set((await m.enrollments.findAll({ where: { childId: { [Op.in]: ids }, status: 'Active',
      enrollmentDate: { [Op.lte]: day } }, transaction }))
      .filter((e) => !e.endedAt || e.endedAt > day).map((e) => e.classId))];
  }
  async function childIds(actor, transaction, day = today()) {
    if (office(actor)) return (await m.children.findAll({ attributes: ['personId'], transaction })).map((c) => c.personId);
    if (actor.activeRole === 'parent') return (await m.guardian_children.findAll({
      where: { guardianId: actor.personId, status: 'Active' }, transaction })).map((r) => r.childId);
    if (actor.activeRole === 'teacher') {
      const ids = await classIds(actor, transaction, false, day);
      const rows = await m.enrollments.findAll({ where: { classId: { [Op.in]: ids }, status: 'Active',
        enrollmentDate: { [Op.lte]: day } }, transaction });
      return [...new Set(rows.filter((e) => !e.endedAt || e.endedAt > day).map((e) => e.childId))];
    }
    return [];
  }
  async function child(actor, childId, transaction) {
    check((await childIds(actor, transaction)).includes(Number(childId)), 'forbidden', 'Child is outside your scope', 403);
    const c = await m.children.findByPk(childId, { transaction });
    check(c, 'not_found', 'Child not found', 404);
    return c;
  }
  async function health(actor, childId, transaction) {
    await child(actor, childId, transaction);
    const record = await m.health_records.findByPk(childId, { transaction });
    if (!record) return null;
    const allergies = await m.allergies.findAll({ where: { childId }, transaction });
    const diseases = await m.diseases.findAll({ where: { childId, ...(actor.activeRole === 'teacher' ? { relevantToCare: true } : {}) }, transaction });
    if (actor.activeRole === 'teacher') return {
      childId: Number(childId), careNotes: record.careNotes,
      allergies: allergies.map((a) => ({ allergyName: a.allergyName, details: a.details, severity: a.severity })),
      diseases: diseases.map((d) => ({ diseaseName: d.diseaseName, details: d.details }))
    };
    return { ...record.toJSON(), allergies, diseases,
      vaccinations: await m.vaccinations.findAll({ where: { childId }, transaction }) };
  }
  async function children(actor, transaction) {
    const ids = await childIds(actor, transaction);
    const rows = await m.children.findAll({ where: { personId: { [Op.in]: ids } }, transaction });
    return Promise.all(rows.map(async (c) => {
      const p = await m.persons.findByPk(c.personId, { transaction });
      const enrollment = await m.enrollments.findOne({ where: { childId: c.personId, status: 'Active' }, transaction });
      const classroom = enrollment && await m.classes.findByPk(enrollment.classId, { transaction });
      const assignment = classroom && await m.homeroom_assignments.findOne({
        where: { classId: classroom.classId, assignedFrom: { [Op.lte]: today() },
          [Op.or]: [{ assignedUntil: null }, { assignedUntil: { [Op.gt]: today() } }] },
        transaction, order: [['assignedFrom', 'DESC']]
      });
      const teacher = assignment && await m.persons.findByPk(assignment.teacherId, { transaction });
      const teacherAccount = assignment && await m.users.findOne({ where: {
        personId: assignment.teacherId, status: 'Active'
      }, transaction });
      const names = { firstName: p.firstName, secondName: p.secondName, thirdName: p.thirdName, lastName: p.lastName };
      const result = { personId: c.personId, ...names,
        name: Object.values(names).filter(Boolean).join(' '), birthDate: c.birthDate,
        class: classroom, classroom: classroom?.className || '', classId: enrollment?.classId || null, enrollment,
        teacherName: teacher ? [teacher.firstName, teacher.lastName].filter(Boolean).join(' ') : '',
        teacherUserId: teacherAccount?.userId || null };
      if (actor.activeRole === 'teacher') return { ...result, health: await health(actor, c.personId, transaction) };
      const links = await m.guardian_children.findAll({ where: { childId: c.personId, status: 'Active' }, transaction });
      const visibleLinks = actor.activeRole === 'parent' ? links.filter((l) => l.guardianId === actor.personId) : links;
      const guardians = await Promise.all(visibleLinks.map(async (l) => {
        const gp = await m.persons.findByPk(l.guardianId, { transaction });
        const gu = await m.users.findOne({ where: { personId: l.guardianId }, transaction });
        const g = await m.guardians.findByPk(l.guardianId, { transaction });
        return { guardianId: l.guardianId, relationType: l.relationType,
          name: [gp?.firstName, gp?.secondName, gp?.thirdName, gp?.lastName].filter(Boolean).join(' '),
          phone: gp?.phone || g?.emergencyPhone || null, emergencyPhone: g?.emergencyPhone || null,
          userId: gu?.userId || null };
      }));
      return { ...c.toJSON(), ...result, nationalId: p.nationalId, phone: p.phone,
        parent: guardians[0] || null, parentPhone: guardians[0]?.phone || null, guardians };
    }));
  }
  async function privateRecord(actor, record, transaction) {
    check(record && [record.senderUserId, record.receiverUserId].includes(actor.userId),
      'forbidden', 'Private conversation access denied', 403);
    if (record.childId) await child(actor, record.childId, transaction);
    return record;
  }
  return { classIds, childIds, child, health, children, privateRecord, office, admin, requireOffice, requireAdmin };
}
module.exports = { policy, office, admin, requireOffice, requireAdmin };
