'use strict';

class DomainError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code, message) => { throw new DomainError(status, code, message); };
const requireValue = (condition, code, message, status = 400) => {
  if (!condition) fail(status, code, message);
};
const digits = (value) => String(value ?? '')
  .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) - (c <= '٩' ? 1632 : 1776)))
  .replace(/[^\d+]/g, '');
function requiredText(value, name, max = 255) {
  requireValue(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max,
    'validation', `${name} is required (maximum ${max} characters)`);
  return value.trim();
}
function dateOnly(value, name = 'date') {
  requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'invalid_date', `${name} must be YYYY-MM-DD`);
  const d = new Date(`${value}T00:00:00.000Z`);
  requireValue(!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value, 'invalid_date', `${name} is invalid`);
  return value;
}
function today(timeZone = process.env.KMS_TIMEZONE || 'Asia/Hebron', now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function allowedFields(body, fields) {
  requireValue(body && typeof body === 'object' && !Array.isArray(body), 'validation', 'Object required');
  const unknown = Object.keys(body).filter((k) => !fields.includes(k));
  requireValue(!unknown.length, 'forbidden_fields', `Unsupported fields: ${unknown.join(', ')}`);
}
const stamps = () => ({ createdAt: new Date(), updatedAt: new Date() });
module.exports = { DomainError, fail, requireValue, digits, requiredText, dateOnly, today, allowedFields, stamps };
