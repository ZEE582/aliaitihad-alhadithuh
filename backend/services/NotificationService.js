const { Notification } = require('../models');

const VALID_TYPES = new Set([
  'registration_request',
  'registration_approved',
  'registration_rejected',
  'message',
  'note',
  'attendance_absent',
  'attendance_late',
  'session_added',
  'session_updated',
  'report_created'
]);

function normalizeRecipients(userIds) {
  const list = Array.isArray(userIds) ? userIds : [userIds];
  const unique = new Set();
  list.forEach((value) => {
    const id = Number(value);
    if (Number.isInteger(id) && id > 0) unique.add(id);
  });
  return Array.from(unique);
}

function sanitizeText(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length ? text.slice(0, 1000) : null;
}

async function create(userIds, payload = {}) {
  try {
    const recipients = normalizeRecipients(userIds);
    if (recipients.length === 0) return [];

    const type = sanitizeText(payload.type);
    const title = sanitizeText(payload.title);

    if (!type || !title || !VALID_TYPES.has(type)) return [];

    const body = sanitizeText(payload.body);
    const link = sanitizeText(payload.link);

    const rows = recipients.map((userId) => ({
      userId,
      type,
      title,
      body,
      link
    }));

    return await Notification.bulkCreate(rows);
  } catch (error) {
    console.error('NotificationService.create failed:', error && error.message);
    return [];
  }
}

module.exports = { create, VALID_TYPES };
