const express = require('express');
const { Op } = require('sequelize');
const { Teacher, Person, User, Subject, Guardian, Child, Child_Guardian, Section, ClassRoom, classSession, sequelize } = require('../models');
const { auth, authorize } = require('../middleware/auth');
const workHoursService = require('../services/WorkHoursService');

const router = express.Router();

const SECTION_INCLUDE = {
  model: Section,
  as: 'assignedSection',
  attributes: ['section_id', 'SectionName', 'Name_level', 'classID'],
  include: [{ model: ClassRoom, as: 'classRoom', attributes: ['classID', 'className'] }]
};

const TEACHER_EDITABLE_FIELDS = [
  'F_name',
  'S_name',
  'Th_name',
  'L_name',
  'T_Number',
  'specialty',
  'years_of_experience',
  'subject_id'
];

const getParentTeacherIds = async (userId) => {
  const guardian = await Guardian.findOne({ where: { userId } });
  if (!guardian) return [];

  const links = await Child_Guardian.findAll({
    where: { GID: guardian.GID },
    attributes: ['child_PersonID']
  });

  const childIds = links.map((l) => l.child_PersonID);
  if (!childIds.length) return [];

  const children = await Child.findAll({
    where: { PersonID: childIds },
    attributes: ['section_id']
  });

  const sectionIds = [...new Set(children.map((c) => c.section_id).filter((id) => id !== null && id !== undefined))];
  if (!sectionIds.length) return [];

  const sections = await Section.findAll({
    where: { section_id: sectionIds },
    attributes: ['assigned_teacher_id']
  });

  return [...new Set(sections.map((s) => s.assigned_teacher_id).filter((id) => id !== null && id !== undefined))];
};

// Get all teachers
router.get('/', auth, async (req, res, next) => {
  try {
    const query = {
      include: [
        {
          model: Person,
          as: 'person',
          attributes: ['PersonID', 'Name']
        },
        {
          model: Subject,
          as: 'subject'
        },
        SECTION_INCLUDE
      ],
      order: [['createdAt', 'DESC']]
    };

    if (req.user.roleType === 'parent') {
      query.attributes = ['PersonID', 'F_name', 'S_name', 'Th_name', 'L_name'];
      query.include[1].attributes = ['Subject_name'];
      query.where = { PersonID: await getParentTeacherIds(req.user.id) };
    } else {
      query.include.push({
        model: User,
        as: 'user',
        attributes: ['id', 'fullName', 'email', 'phone', 'roleType', 'createdAt']
      });
    }

    const teachers = await Teacher.findAll(query);
    res.json(teachers);
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Server error';
    return next(error);
  }
});

// Get teacher users without a linked Teacher profile (admin only)
router.get('/unlinked', auth, authorize('admin'), async (req, res, next) => {
  try {
    const users = await User.findAll({
      where: { roleType: 'teacher' },
      attributes: ['id', 'fullName', 'email', 'phone', 'roleType']
    });

    const teachers = await Teacher.findAll({ attributes: ['userId'] });
    const linkedUserIds = new Set(teachers.map((teacher) => teacher.userId));

    res.json(users.filter((user) => !linkedUserIds.has(user.id)));
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Server error';
    return next(error);
  }
});

// Get teacher by ID
router.get('/:id', auth, async (req, res, next) => {
  try {
    const query = {
      include: [
        {
          model: Person,
          as: 'person',
          attributes: ['PersonID', 'Name']
        },
        {
          model: Subject,
          as: 'subject'
        },
        SECTION_INCLUDE
      ]
    };

    if (req.user.roleType === 'parent') {
      query.attributes = ['PersonID', 'F_name', 'S_name', 'Th_name', 'L_name'];
      query.include[1].attributes = ['Subject_name'];

      const teacherIds = await getParentTeacherIds(req.user.id);
      if (!teacherIds.map(Number).includes(Number(req.params.id))) {
        return res.status(403).json({ message: 'Not authorized' });
      }
    } else {
      query.include.push({
        model: User,
        as: 'user',
        attributes: ['id', 'fullName', 'email', 'phone', 'roleType']
      });
    }

    const teacher = await Teacher.findByPk(req.params.id, query);

    if (!teacher) {
      return res.status(404).json({ message: 'Teacher not found' });
    }

    res.json(teacher);
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Server error';
    return next(error);
  }
});

// Get weekly schedule for a teacher
const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const ARABIC_DAY_NAMES = {
  'الاحد': 'sunday',
  'الاثنين': 'monday',
  'الثلاثاء': 'tuesday',
  'الاربعاء': 'wednesday',
  'الخميس': 'thursday',
  'الجمعة': 'friday',
  'السبت': 'saturday'
};

function normalizeDayText(value) {
  return String(value || '')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\s+/g, '')
    .trim();
}

function normalizeDayKey(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim().toLowerCase();
  if (WEEKDAY_KEYS.includes(raw)) return raw;
  const normalized = normalizeDayText(raw);
  if (ARABIC_DAY_NAMES[normalized]) return ARABIC_DAY_NAMES[normalized];
  const withoutArticle = normalized.replace(/^ال/, '');
  const english = withoutArticle.charAt(0).toUpperCase() + withoutArticle.slice(1);
  if (WEEKDAY_KEYS.includes(english)) return english;
  return null;
}

router.get('/:id/schedule', auth, async (req, res, next) => {
  try {
    const role = req.user.roleType;
    const teacherId = Number(req.params.id);

    if (role === 'parent') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (role === 'teacher') {
      const ownProfile = await Teacher.findOne({ where: { userId: req.user.id }, attributes: ['PersonID'] });
      if (!ownProfile || Number(ownProfile.PersonID) !== teacherId) {
        return res.status(403).json({ message: 'Not authorized' });
      }
    } else if (role !== 'admin' && role !== 'secretary') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const teacher = await Teacher.findByPk(teacherId, {
      include: [{ model: Person, as: 'person', attributes: ['PersonID', 'Name'] }]
    });
    if (!teacher) {
      return res.status(404).json({ message: 'Teacher not found' });
    }

    const sessions = await classSession.findAll({
      where: { teacher_PersonID: teacherId },
      include: [
        { model: Subject, as: 'subject', attributes: ['SubjectID', 'Subject_name'] },
        { model: Section, as: 'section', attributes: ['section_id', 'SectionName'] }
      ],
      order: [['Date', 'ASC'], ['Period', 'ASC']]
    });

    const dayBuckets = {};
    WEEKDAY_KEYS.forEach((key) => {
      dayBuckets[key] = [];
    });

    const ignored = [];

    for (const session of sessions) {
      const resolved = workHoursService.resolveSessionPeriod(session.Period, session.Duration);

      if (!resolved) {
        ignored.push({ SessionID: session.SessionID, period: session.Period, reason: 'invalid_period' });
        continue;
      }

      let dayKey = null;
      if (session.Date) {
        const raw = String(session.Date).slice(0, 10);
        const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (match) {
          const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
          if (!Number.isNaN(date.getTime())) {
            dayKey = WEEKDAY_KEYS[date.getDay()];
          }
        } else {
          const date = new Date(session.Date);
          if (!Number.isNaN(date.getTime())) {
            dayKey = WEEKDAY_KEYS[date.getDay()];
          }
        }
      }
      if (!dayKey && typeof session.day === 'string') {
        dayKey = normalizeDayKey(session.day);
      }
      if (!dayKey) {
        ignored.push({ SessionID: session.SessionID, period: session.Period, reason: 'invalid_day' });
        continue;
      }

      const duration = session.Duration != null
        ? Number(session.Duration)
        : (resolved && resolved.start != null && resolved.end != null ? resolved.end - resolved.start : null);

      dayBuckets[dayKey].push({
        SessionID: session.SessionID,
        date: session.Date || null,
        period: session.Period,
        startMinutes: resolved && resolved.start != null ? resolved.start : null,
        endMinutes: resolved && resolved.end != null ? resolved.end : null,
        durationMinutes: Number.isFinite(duration) ? duration : null,
        subjectId: session.SubjectID || null,
        subjectName: session.subject ? session.subject.Subject_name : null,
        sectionId: session.section_id || null,
        sectionName: session.section ? session.section.SectionName : null,
        notes: session.Notes || null
      });
    }

    Object.keys(dayBuckets).forEach((key) => {
      dayBuckets[key].sort((a, b) => {
        const aStart = a.startMinutes == null ? -1 : a.startMinutes;
        const bStart = b.startMinutes == null ? -1 : b.startMinutes;
        return aStart - bStart;
      });
    });

    const workHours = await workHoursService.getWorkHours();

    res.json({
      teacherId,
      teacherName: teacher.person ? teacher.person.Name : null,
      workHours,
      days: WEEKDAY_KEYS.map((key) => ({ day: key, sessions: dayBuckets[key] })),
      ignored
    });
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to fetch teacher schedule';
    return next(error);
  }
});

// Create teacher profile
router.post('/', auth, authorize('admin'), async (req, res) => {
  return res.status(400).json({
    message: 'Teacher accounts are created via POST /api/users'
  });
});

// Update teacher
router.put('/:id', auth, authorize('admin'), async (req, res, next) => {
  try {
    let teacher = await Teacher.findByPk(req.params.id);
    if (!teacher) {
      teacher = await Teacher.findOne({ where: { userId: req.params.id } });
    }
    if (!teacher) {
      return res.status(404).json({ message: 'Teacher not found' });
    }

    const payload = {};
    TEACHER_EDITABLE_FIELDS.forEach((field) => {
      if (req.body[field] !== undefined) payload[field] = req.body[field];
    });

    await teacher.update(payload);

    const touchesName = ['F_name', 'S_name', 'Th_name', 'L_name'].some(
      (field) => payload[field] !== undefined
    );
    if (touchesName) {
      const fullName = [teacher.F_name, teacher.S_name, teacher.Th_name, teacher.L_name]
        .filter(Boolean)
        .join(' ');
      await Person.update({ Name: fullName }, { where: { PersonID: teacher.PersonID } });
    }

    const updated = await Teacher.findByPk(teacher.PersonID, {
      include: [
        { model: Person, as: 'person', attributes: ['PersonID', 'Name'] },
        { model: Subject, as: 'subject' },
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone', 'roleType'] },
        SECTION_INCLUDE
      ]
    });
    res.json(updated);
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Server error';
    return next(error);
  }
});

// Delete teacher (admin only)
router.delete('/:id', auth, authorize('admin'), async (req, res, next) => {
  const transaction = await sequelize.transaction();
  try {
    let teacher = await Teacher.findByPk(req.params.id, { transaction });
    if (!teacher) {
      teacher = await Teacher.findOne({ where: { userId: req.params.id }, transaction });
    }
    if (!teacher) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Teacher not found' });
    }

    const assignedSection = await Section.findOne({
      where: { assigned_teacher_id: teacher.PersonID },
      transaction
    });
    if (assignedSection) {
      await transaction.rollback();
      return res.status(409).json({ message: 'Teacher is assigned to a section and cannot be deleted' });
    }

    const personId = teacher.PersonID;
    const linkedUserId = teacher.userId;

    await teacher.destroy({ transaction });
    await Person.destroy({ where: { PersonID: personId }, transaction });
    if (linkedUserId) {
      await User.destroy({ where: { id: linkedUserId }, transaction });
    }

    await transaction.commit();
    res.json({ message: 'Teacher deleted successfully' });
  } catch (error) {
    try { await transaction.rollback(); } catch (e) {}
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({ message: 'Teacher has linked records and cannot be deleted' });
    }
    error.status = 500;
    error.publicMessage = 'Server error';
    return next(error);
  }
});

module.exports = router;
