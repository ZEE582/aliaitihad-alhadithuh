const express = require('express');
const { Attendance, Child, ClassRoom, Guardian, Child_Guardian, Section, Teacher } = require('../models');
const { assertCanAccessChild } = require('../utils/access');
const { toLatinDigits } = require('../utils/digits');
const dates = require('../utils/dates');
const { auth, authorize } = require('../middleware/auth');
const notificationService = require('../services/NotificationService');
const { Op, Sequelize } = require('sequelize');

const router = express.Router();

async function getParentUserIdOfChild(childId) {
  try {
    const links = await Child_Guardian.findAll({
      where: { child_PersonID: childId },
      attributes: ['GID']
    });
    const gids = links.map((link) => link.GID);
    if (gids.length === 0) return null;

    const guardians = await Guardian.findAll({
      where: { GID: { [Op.in]: gids } },
      attributes: ['userId']
    });
    const parent = guardians.find((g) => g.userId != null);
    return parent ? parent.userId : null;
  } catch (error) {
    return null;
  }
}

// Get all attendance records
router.get('/', auth, async (req, res, next) => {
  try {
    const { childId, child_PersonID, classId, classID, date, AttendanceDate, status, Status } = req.query;
    let where = {};
    let ownChildIds = null;

    // Parents can only see attendance of their own children
    if (req.user.roleType === 'parent') {
      const guardian = await Guardian.findOne({ where: { userId: req.user.id } });
      if (guardian) {
        const relations = await Child_Guardian.findAll({
          where: { GID: guardian.GID },
          attributes: ['child_PersonID']
        });
        const childIds = relations.map(r => r.child_PersonID);
        ownChildIds = childIds;
        where.child_PersonID = { [Op.in]: childIds };
      } else {
        return res.json([]);
      }
    }

    // Teachers can only see attendance of children in their assigned section
    if (req.user.roleType === 'teacher') {
      const teacher = await Teacher.findOne({ where: { userId: req.user.id } });
      if (!teacher) return res.json([]);
      const section = await Section.findOne({ where: { assigned_teacher_id: teacher.PersonID } });
      if (!section) return res.json([]);
      const sectionChildren = await Child.findAll({
        where: { section_id: section.section_id },
        attributes: ['PersonID']
      });
      const childIds = sectionChildren.map(c => c.PersonID);
      ownChildIds = childIds;
      where.child_PersonID = { [Op.in]: childIds };
    }

    const targetChildId = childId || child_PersonID;
    const targetClassId = classId || classID;
    const targetDate = toLatinDigits(date || AttendanceDate);
    const targetStatus = status || Status;

    if (targetChildId) {
      if (ownChildIds) {
        // A parent may only narrow to one of their own children
        if (!ownChildIds.map(String).includes(String(targetChildId))) {
          return res.status(403).json({ message: 'Not authorized' });
        }
        where.child_PersonID = Number(targetChildId);
      } else {
        where.child_PersonID = targetChildId;
      }
    }
    if (targetClassId) where.classID = targetClassId;
    if (targetStatus) where.Status = targetStatus;

    const filters = [where];
    if (targetDate) {
      filters.push(
        Sequelize.where(Sequelize.fn('DATE', Sequelize.col('AttendanceDate')), '=', targetDate)
      );
    }

    const attendance = await Attendance.findAll({
      where: { [Op.and]: filters },
      include: [
        {
          model: Child,
          as: 'child',
          attributes: ['PersonID', 'F_name', 'L_name', 'gender']
        },
        {
          model: ClassRoom,
          as: 'classRoom',
          attributes: ['classID', 'className']
        }
      ],
      order: [['AttendanceDate', 'DESC']]
    });

    const byChildDay = new Map();
    for (const row of attendance) {
      const dayKey = dates.attendanceDayKey(row.AttendanceDate);
      const key = `${row.child_PersonID}|${dayKey}`;
      const current = byChildDay.get(key);
      if (!current || (row.recordedByRole === 'admin' && current.recordedByRole !== 'admin')) {
        byChildDay.set(key, row);
      }
    }
    const effectiveIds = new Set([...byChildDay.values()].map(r => r.AttendanceID));
    res.json(attendance.filter(r => effectiveIds.has(r.AttendanceID)));
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to fetch attendance records';
    return next(error);
  }
});

// Get attendance summaries across a date range (previous records)
router.get('/range', auth, async (req, res, next) => {
  try {
    const fromRaw = toLatinDigits(req.query.from || req.query.fromDate);
    const toRaw = toLatinDigits(req.query.to || req.query.toDate);
    const isoShape = /^\d{4}-\d{2}-\d{2}$/;
    if (!fromRaw || !toRaw || !isoShape.test(fromRaw) || !isoShape.test(toRaw)) {
      return res.status(400).json({ message: 'from and to dates are required in YYYY-MM-DD format', code: 'invalid_range' });
    }
    if (fromRaw > toRaw) {
      return res.status(400).json({ message: 'from must be before or equal to to', code: 'invalid_range' });
    }

    const todayIso = dates.projectToday();
    const to = toRaw > todayIso ? todayIso : toRaw;

    let where = {};
    let ownChildIds = null;

    if (req.user.roleType === 'parent') {
      const guardian = await Guardian.findOne({ where: { userId: req.user.id } });
      if (!guardian) return res.json({ from: fromRaw, to, days: [] });
      const relations = await Child_Guardian.findAll({
        where: { GID: guardian.GID },
        attributes: ['child_PersonID']
      });
      const childIds = relations.map(r => r.child_PersonID);
      ownChildIds = childIds;
      where.child_PersonID = { [Op.in]: childIds };
    } else if (req.user.roleType === 'teacher') {
      const teacher = await Teacher.findOne({ where: { userId: req.user.id } });
      if (!teacher) return res.json({ from: fromRaw, to, days: [] });
      const section = await Section.findOne({ where: { assigned_teacher_id: teacher.PersonID } });
      if (!section) return res.json({ from: fromRaw, to, days: [] });
      const sectionChildren = await Child.findAll({
        where: { section_id: section.section_id },
        attributes: ['PersonID']
      });
      const childIds = sectionChildren.map(c => c.PersonID);
      ownChildIds = childIds;
      where.child_PersonID = { [Op.in]: childIds };
    }

    const targetChildId = req.query.childId || req.query.child_PersonID;
    const targetClassId = req.query.classId || req.query.classID;

    if (targetChildId) {
      if (ownChildIds && !ownChildIds.map(String).includes(String(targetChildId))) {
        return res.status(403).json({ message: 'Not authorized' });
      }
      where.child_PersonID = Number(targetChildId);
    }
    if (targetClassId) where.classID = targetClassId;

    const rows = await Attendance.findAll({
      where: {
        [Op.and]: [
          where,
          Sequelize.where(Sequelize.fn('DATE', Sequelize.col('AttendanceDate')), {
            [Op.between]: [fromRaw, to]
          })
        ]
      },
      order: [['AttendanceDate', 'ASC']]
    });

    const byChildDay = new Map();
    for (const row of rows) {
      const dayKey = dates.attendanceDayKey(row.AttendanceDate);
      const key = `${row.child_PersonID}|${dayKey}`;
      const current = byChildDay.get(key);
      if (!current || (row.recordedByRole === 'admin' && current.recordedByRole !== 'admin')) {
        byChildDay.set(key, row);
      }
    }

    const isAdmin = req.user.roleType === 'admin';

    const daysMap = new Map();
    for (const row of rows) {
      const dayKey = dates.attendanceDayKey(row.AttendanceDate);
      if (!daysMap.has(dayKey)) {
        daysMap.set(dayKey, {
          date: dayKey,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          total: 0,
          effectiveRole: null,
          teacherRecord: null,
          adminRecord: null
        });
      }
      const day = daysMap.get(dayKey);
      const isTeacherRow = row.recordedByRole === 'teacher';
      if (isTeacherRow) {
        if (!day.teacherRecord) day.teacherRecord = { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
        day.teacherRecord.total += 1;
        if (row.Status === 'Present') day.teacherRecord.present += 1;
        else if (row.Status === 'Absent') day.teacherRecord.absent += 1;
        else if (row.Status === 'Late') day.teacherRecord.late += 1;
        else if (row.Status === 'Excused') day.teacherRecord.excused += 1;
      } else {
        if (!day.adminRecord) day.adminRecord = { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
        day.adminRecord.total += 1;
        if (row.Status === 'Present') day.adminRecord.present += 1;
        else if (row.Status === 'Absent') day.adminRecord.absent += 1;
        else if (row.Status === 'Late') day.adminRecord.late += 1;
        else if (row.Status === 'Excused') day.adminRecord.excused += 1;
      }
    }

    for (const row of byChildDay.values()) {
      const dayKey = dates.attendanceDayKey(row.AttendanceDate);
      const day = daysMap.get(dayKey);
      if (!day) continue;
      day.total += 1;
      if (row.Status === 'Present') day.present += 1;
      else if (row.Status === 'Absent') day.absent += 1;
      else if (row.Status === 'Late') day.late += 1;
      else if (row.Status === 'Excused') day.excused += 1;
      if (row.recordedByRole === 'admin') day.effectiveRole = 'admin';
      else if (!day.effectiveRole) day.effectiveRole = row.recordedByRole || null;
    }

    const days = [...daysMap.values()]
      .map((day) => {
        if (!isAdmin) {
          delete day.teacherRecord;
          delete day.adminRecord;
        }
        return day;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    res.json({ from: fromRaw, to, days });
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to fetch attendance range';
    return next(error);
  }
});

// Authoritative list of the days a child was absent (effective record only)
router.get('/absence-days', auth, async (req, res, next) => {
  try {
    const isoShape = /^\d{4}-\d{2}-\d{2}$/;
    const fromRaw = toLatinDigits(req.query.from || req.query.fromDate);
    const toRaw = toLatinDigits(req.query.to || req.query.toDate);
    const today = dates.projectToday();

    let from = fromRaw;
    let to = toRaw;
    if (!from && !to) {
      const month = dates.projectMonth();
      from = month.from;
      to = month.to;
    }
    if (!from || !to || !isoShape.test(from) || !isoShape.test(to)) {
      return res.status(400).json({ message: 'from and to dates are required in YYYY-MM-DD format', code: 'invalid_range' });
    }
    if (from > to) {
      return res.status(400).json({ message: 'from must be before or equal to to', code: 'invalid_range' });
    }
    if (to > today) to = today;

    const targetChildId = req.query.childId || req.query.child_PersonID;
    let where = {};

    if (req.user.roleType === 'parent') {
      const guardian = await Guardian.findOne({ where: { userId: req.user.id } });
      if (!guardian) return res.json({ childId: targetChildId || null, from, to, days: [] });
      const relations = await Child_Guardian.findAll({
        where: { GID: guardian.GID },
        attributes: ['child_PersonID']
      });
      const childIds = relations.map((r) => r.child_PersonID);
      if (targetChildId) {
        if (!childIds.map(String).includes(String(targetChildId))) {
          return res.status(403).json({ message: 'Not authorized' });
        }
        where.child_PersonID = Number(targetChildId);
      } else {
        where.child_PersonID = { [Op.in]: childIds };
      }
    } else if (req.user.roleType === 'teacher') {
      const teacher = await Teacher.findOne({ where: { userId: req.user.id } });
      if (!teacher) return res.json({ childId: targetChildId || null, from, to, days: [] });
      const section = await Section.findOne({ where: { assigned_teacher_id: teacher.PersonID } });
      if (!section) return res.json({ childId: targetChildId || null, from, to, days: [] });
      const sectionChildren = await Child.findAll({
        where: { section_id: section.section_id },
        attributes: ['PersonID']
      });
      const childIds = sectionChildren.map((c) => c.PersonID);
      if (targetChildId) {
        if (!childIds.map(String).includes(String(targetChildId))) {
          return res.status(403).json({ message: 'Not authorized' });
        }
        where.child_PersonID = Number(targetChildId);
      } else {
        where.child_PersonID = { [Op.in]: childIds };
      }
    } else if (targetChildId) {
      where.child_PersonID = Number(targetChildId);
    }

    const rows = await Attendance.findAll({
      where: {
        [Op.and]: [
          where,
          Sequelize.where(Sequelize.fn('DATE', Sequelize.col('AttendanceDate')), {
            [Op.between]: [from, to]
          })
        ]
      },
      order: [['AttendanceDate', 'ASC']]
    });

    const byChildDay = new Map();
    for (const row of rows) {
      const dayKey = dates.attendanceDayKey(row.AttendanceDate);
      const key = `${row.child_PersonID}|${dayKey}`;
      const current = byChildDay.get(key);
      if (!current || (row.recordedByRole === 'admin' && current.recordedByRole !== 'admin')) {
        byChildDay.set(key, row);
      }
    }

    const days = [...byChildDay.values()]
      .filter((row) => row.Status === 'Absent' || row.Status === 'Excused')
      .map((row) => ({
        attendanceId: row.AttendanceID,
        childId: row.child_PersonID,
        date: dates.attendanceDayKey(row.AttendanceDate),
        status: row.Status,
        reason: row.Reason || '',
        recordedByRole: row.recordedByRole || null
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    res.json({ childId: targetChildId ? Number(targetChildId) : null, from, to, days });
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to fetch absence days';
    return next(error);
  }
});

// Get attendance by ID
router.get('/:id', auth, async (req, res, next) => {
  try {
    const attendance = await Attendance.findByPk(req.params.id, {
      include: [
        {
          model: Child,
          as: 'child',
          attributes: ['PersonID', 'F_name', 'L_name', 'gender']
        },
        {
          model: ClassRoom,
          as: 'classRoom',
          attributes: ['classID', 'className']
        }
      ]
    });
    
    if (!attendance) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }

    await assertCanAccessChild(req.user, attendance.child_PersonID);

    res.json(attendance);
  } catch (error) {
    if (error.message === 'Not authorized') {
      error.status = 403;
      return next(error);
    }
    error.status = 500;
    error.publicMessage = 'Failed to fetch attendance record';
    return next(error);
  }
});

const CHILD_STATUS_MAP = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  absent_unexcused: 'Absent',
  absent_excused: 'Excused',
  excused: 'Excused',
  Present: 'Present',
  Absent: 'Absent',
  Late: 'Late',
  Excused: 'Excused'
};

function normalizeStatusKey(value) {
  if (value == null) return null;
  const key = String(value);
  return CHILD_STATUS_MAP[key] !== undefined ? CHILD_STATUS_MAP[key] : null;
}

function normalizeDateOnly(value) {
  const normalized = toLatinDigits(value);
  if (normalized == null || normalized === '') {
    return dates.projectToday();
  }
  if (typeof normalized === 'string') return normalized.slice(0, 10);
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return dates.projectToday();
  return parsed.toISOString().slice(0, 10);
}

async function resolveAttendanceClassId(child, requestedClassId) {
  if (requestedClassId != null && requestedClassId !== '') {
    return Number(requestedClassId);
  }
  if (child.classID != null) return child.classID;
  if (child.section_id != null) {
    const section = await Section.findByPk(child.section_id, {
      attributes: ['classID']
    });
    if (section && section.classID != null) return section.classID;
  }
  const firstClass = await ClassRoom.findOne({
    attributes: ['classID'],
    order: [['classID', 'ASC']]
  });
  return firstClass ? firstClass.classID : null;
}

// Create attendance record (admin and teacher only) - upsert per child + day
router.post('/', auth, authorize('admin', 'teacher'), async (req, res, next) => {
  try {
    const { child_PersonID, childId, classID, classId, AttendanceDate, date, Status, status, Reason, reason } = req.body;

    const targetChildId = child_PersonID || childId;
    await assertCanAccessChild(req.user, targetChildId);

    const child = await Child.findByPk(Number(targetChildId), {
      attributes: ['PersonID', 'classID', 'section_id']
    });
    if (!child) {
      return res.status(404).json({ message: 'Child not found' });
    }

    const statusKey = normalizeStatusKey(Status || status || 'Present');
    if (!statusKey) {
      return res.status(400).json({ message: 'Invalid attendance status' });
    }

    const childClassID = await resolveAttendanceClassId(child, classID || classId);
    if (childClassID == null) {
      return res.status(400).json({ message: 'No class available for attendance record' });
    }
    const attDate = normalizeDateOnly(AttendanceDate || date);
    const today = dates.projectToday();
    if (attDate > today) {
      return res.status(400).json({ message: 'Attendance date cannot be in the future', code: 'future_date' });
    }

    const recorderRole = req.user.roleType === 'admin' ? 'admin' : 'teacher';

    const existing = await Attendance.findOne({
      where: {
        child_PersonID: child.PersonID,
        recordedByRole: recorderRole,
        [Op.and]: [
          Sequelize.where(Sequelize.fn('DATE', Sequelize.col('AttendanceDate')), '=', attDate)
        ]
      }
    });

    let attendance;
    if (existing) {
      await existing.update({
        classID: childClassID,
        Status: statusKey,
        Reason: reason !== undefined ? reason : (Reason !== undefined ? Reason : existing.Reason)
      });
      attendance = existing;
    } else {
      attendance = await Attendance.create({
        child_PersonID: child.PersonID,
        classID: childClassID,
        AttendanceDate: attDate,
        Status: statusKey,
        Reason: Reason || reason || '',
        recordedByRole: recorderRole
      });
    }

    const parentUserId = await getParentUserIdOfChild(child.PersonID);
    if (parentUserId && (statusKey === 'Absent' || statusKey === 'Late')) {
      await notificationService.create(parentUserId, {
        type: statusKey === 'Absent' ? 'attendance_absent' : 'attendance_late',
        title: statusKey === 'Absent' ? 'طھط³ط¬ظٹظ„ ط؛ظٹط§ط¨' : 'طھط³ط¬ظٹظ„ طھط£ط®ط±',
        body: `طھظ… طھط³ط¬ظٹظ„ ${statusKey === 'Absent' ? 'ط؛ظٹط§ط¨' : 'طھط£ط®ط±'} ط§ظ„ط·ظپظ„ ط¨طھط§ط±ظٹط® ${attDate}`,
        link: 'attendance'
      });
    }

    const newAttendance = await Attendance.findByPk(attendance.AttendanceID, {
      include: [
        {
          model: Child,
          as: 'child',
          attributes: ['PersonID', 'F_name', 'L_name']
        },
        {
          model: ClassRoom,
          as: 'classRoom',
          attributes: ['classID', 'className']
        }
      ]
    });

    res.status(201).json(newAttendance);
  } catch (error) {
    if (error.message === 'Not authorized') {
      error.status = 403;
      return next(error);
    }
    error.status = 500;
    error.publicMessage = 'Failed to create attendance record';
    return next(error);
  }
});

// Update attendance
router.put('/:id', auth, authorize('admin', 'teacher'), async (req, res, next) => {
  try {
    const attendance = await Attendance.findByPk(req.params.id);
    if (!attendance) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }

    await assertCanAccessChild(req.user, attendance.child_PersonID);

    const allowedRole = req.user.roleType === 'admin' ? 'admin' : 'teacher';
    if (attendance.recordedByRole !== allowedRole) {
      return res.status(403).json({ message: 'Not authorized to modify this record', code: 'wrong_record_role' });
    }

    const { Status, status, Reason, reason, AttendanceDate, date } = req.body;

    const statusKeyRaw = Status || status;
    let statusValue = attendance.Status;
    if (statusKeyRaw !== undefined) {
      const mapped = normalizeStatusKey(statusKeyRaw);
      if (!mapped) {
        return res.status(400).json({ message: 'Invalid attendance status' });
      }
      statusValue = mapped;
    }

    const newDateRaw = AttendanceDate || date;
    let dateValue = attendance.AttendanceDate;
    if (newDateRaw !== undefined && newDateRaw !== null && newDateRaw !== '') {
      const newDate = normalizeDateOnly(newDateRaw);
      const today = dates.projectToday();
      if (newDate > today) {
        return res.status(400).json({ message: 'Attendance date cannot be in the future', code: 'future_date' });
      }
      const clash = await Attendance.findOne({
        where: {
          child_PersonID: attendance.child_PersonID,
          recordedByRole: attendance.recordedByRole,
          AttendanceID: { [Op.ne]: attendance.AttendanceID },
          [Op.and]: [
            Sequelize.where(Sequelize.fn('DATE', Sequelize.col('AttendanceDate')), '=', newDate)
          ]
        }
      });
      if (clash) {
        return res.status(409).json({ message: 'Another record exists for this child, date and role', code: 'duplicate_record' });
      }
      dateValue = newDate;
    }

    await attendance.update({
      Status: statusValue,
      Reason: Reason !== undefined ? Reason : (reason !== undefined ? reason : attendance.Reason),
      AttendanceDate: dateValue
    });
    
    const updatedAttendance = await Attendance.findByPk(req.params.id, {
      include: [
        {
          model: Child,
          as: 'child',
          attributes: ['PersonID', 'F_name', 'L_name']
        },
        {
          model: ClassRoom,
          as: 'classRoom',
          attributes: ['classID', 'className']
        }
      ]
    });

    res.json(updatedAttendance);
  } catch (error) {
    if (error.message === 'Not authorized') {
      error.status = 403;
      return next(error);
    }
    error.status = 500;
    error.publicMessage = 'Failed to update attendance';
    return next(error);
  }
});

// Delete attendance (admin only)
router.delete('/:id', auth, authorize('admin'), async (req, res, next) => {
  try {
    const attendance = await Attendance.findByPk(req.params.id);
    if (!attendance) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    await attendance.destroy();
    res.json({ message: 'Attendance record deleted successfully' });
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to delete';
    return next(error);
  }
});

// ==========================================
// Teacher Attendance Endpoints (Teacher Attendance)
// ==========================================

const { TeacherAttendance } = require('../models');

// GET /api/attendance/teachers/all - List teacher attendance records
router.get('/teachers/all', auth, authorize('admin'), async (req, res, next) => {
  try {
    const { teacherId, date, status } = req.query;
    let where = {};
    if (teacherId) where.TeacherID = teacherId;
    if (date) where.Date = toLatinDigits(date);
    if (status) where.Status = status;

    const records = await TeacherAttendance.findAll({
      where,
      include: [
        {
          model: Teacher,
          as: 'teacher',
          attributes: ['PersonID', 'F_name', 'S_name', 'T_Number', 'specialty']
        }
      ],
      order: [['Date', 'DESC']]
    });
    res.json(records);
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to fetch teacher attendance records';
    return next(error);
  }
});

// POST /api/attendance/teachers - Create teacher attendance record
router.post('/teachers', auth, authorize('admin'), async (req, res, next) => {
  try {
    const { TeacherID, Date: attDate, Status, Excuse, ExcuseAttachment } = req.body;
    if (!TeacherID || !attDate || !Status) {
      return res.status(400).json({ message: 'TeacherID, Date, and Status are required' });
    }

    const record = await TeacherAttendance.create({
      TeacherID,
      Date: toLatinDigits(attDate),
      Status,
      Excuse,
      ExcuseAttachment
    });
    res.status(201).json(record);
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to create teacher attendance record';
    return next(error);
  }
});

// PUT /api/attendance/teachers/:id - Update teacher attendance record
router.put('/teachers/:id', auth, authorize('admin'), async (req, res, next) => {
  try {
    const record = await TeacherAttendance.findByPk(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    const { Status, Excuse, ExcuseAttachment, Date: attDate } = req.body;
    await record.update({
      Status: Status || record.Status,
      Excuse: Excuse !== undefined ? Excuse : record.Excuse,
      ExcuseAttachment: ExcuseAttachment !== undefined ? ExcuseAttachment : record.ExcuseAttachment,
      Date: attDate ? toLatinDigits(attDate) : record.Date
    });
    res.json(record);
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to update teacher attendance record';
    return next(error);
  }
});

// DELETE /api/attendance/teachers/:id - Delete teacher attendance record
router.delete('/teachers/:id', auth, authorize('admin'), async (req, res, next) => {
  try {
    const record = await TeacherAttendance.findByPk(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    await record.destroy();
    res.json({ message: 'Attendance record deleted successfully' });
  } catch (error) {
    error.status = 500;
    error.publicMessage = 'Failed to delete attendance record';
    return next(error);
  }
});

module.exports = router;
