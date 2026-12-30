'use strict';

const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { requireValue: check } = require('./validation');

function detect(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['image/png', '.png'];
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return ['image/jpeg', '.jpg'];
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', '.webp'];
  if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') return ['application/pdf', '.pdf'];
  return null;
}
module.exports = function attachments(router, { db, access, run, send, options }) {
  const m = db.models;
  const directory = path.resolve(options.uploadDirectory || process.env.KMS_UPLOAD_DIRECTORY || path.join(__dirname, '../data/attachments'));
  const upload = multer({ storage: multer.memoryStorage(), limits: {
    fileSize: Number(process.env.KMS_UPLOAD_MAX_BYTES || 5 * 1024 * 1024), files: 1, fields: 4
  } });
  async function authorize(actor, row, transaction, write = false) {
    if (row.messageId) {
      const message = await m.messages.findByPk(row.messageId, { transaction });
      await access.privateRecord(actor, message, transaction);
      if (write) check(message.senderUserId === actor.userId, 'forbidden', 'Only the sender may attach to a message', 403);
    } else {
      await access.child(actor, row.attendanceChildId, transaction);
      const attendance = await m.child_attendance.findOne({ where: {
        childId: row.attendanceChildId, attendanceDate: row.attendanceDate
      }, transaction });
      check(attendance, 'not_found', 'Attendance record not found', 404);
      if (write) check(access.office(actor) || (actor.activeRole === 'teacher' && attendance.recordedByUserId === actor.userId),
        'forbidden', 'Attachment write denied', 403);
    }
  }
  function ownerFrom(params) {
    const present = (key) => params[key] !== undefined && params[key] !== null && params[key] !== '';
    const hasMessage = present('messageId');
    const hasAttendance = present('childId') || present('attendanceDate');
    check(hasMessage !== hasAttendance, 'attachment_owner', 'Provide either messageId or childId with attendanceDate, exclusively');
    if (hasMessage) {
      const messageId = Number(params.messageId);
      check(Number.isInteger(messageId) && messageId > 0, 'attachment_owner', 'Invalid messageId');
      return { messageId };
    }
    const attendanceChildId = Number(params.childId);
    check(present('childId') && present('attendanceDate') && Number.isInteger(attendanceChildId) && attendanceChildId > 0 &&
      typeof params.attendanceDate === 'string', 'attachment_owner', 'Invalid childId or attendanceDate');
    return { attendanceChildId, attendanceDate: params.attendanceDate };
  }
  router.get('/attachments', send(async (req) => {
    const owner = ownerFrom(req.query);
    await authorize(req.actor, owner);
    return (await m.attachments.findAll({ where: owner })).map((row) => ({
      attachmentId: row.attachmentId, originalName: row.originalName, mimeType: row.mimeType, size: row.size
    }));
  }));
  router.post('/attachments', upload.single('file'), run(async (req, res) => {
    check(req.file, 'file_required', 'File required');
    const owner = ownerFrom(req.body);
    const type = detect(req.file.buffer);
    check(type && type[0] === req.file.mimetype, 'file_type', 'File content and MIME must match an allowed PNG/JPEG/WebP/PDF type');
    check(!/[\\/\u0000-\u001f]/.test(req.file.originalname), 'file_name', 'Unsafe filename');
    const storageKey = `${crypto.randomUUID()}${type[1]}`;
    const filename = path.join(directory, storageKey);
    await fs.mkdir(directory, { recursive: true });
    try {
      const row = await db.write(async (transaction) => {
        await authorize(req.actor, owner, transaction, true);
        await fs.writeFile(filename, req.file.buffer, { flag: 'wx' });
        return m.attachments.create({ ...owner, storageKey, originalName: req.file.originalname,
          mimeType: type[0], size: req.file.size, uploadedByUserId: req.actor.userId, createdAt: new Date() }, { transaction });
      });
      res.status(201).json({ attachmentId: row.attachmentId, originalName: row.originalName, mimeType: row.mimeType, size: row.size });
    } catch (error) {
      await fs.rm(filename, { force: true });
      throw error;
    }
  }));
  router.get('/attachments/:id', run(async (req, res) => {
    const row = await m.attachments.findByPk(req.params.id);
    check(row, 'not_found', 'Attachment not found', 404);
    await authorize(req.actor, row);
    check(path.basename(row.storageKey) === row.storageKey, 'invalid_storage_key', 'Invalid attachment reference');
    res.set('Cache-Control', 'no-store');
    res.type(row.mimeType);
    res.download(path.join(directory, row.storageKey), row.originalName);
  }));
};
module.exports.detect = detect;
