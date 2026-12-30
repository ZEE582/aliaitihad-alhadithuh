const { Setting } = require('../models');

const SUPPORTED_DURATIONS = [30, 45, 60, 90];
const DEFAULT_WORK_HOURS = { start: '08:00', end: '12:00' };
const WORK_HOURS_KEY = 'work_hours';

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const PERIOD_RE = /^([01]\d|2[0-3]):([0-5]\d) - ([01]\d|2[0-3]):([0-5]\d)$/;
const FLEXIBLE_PERIOD_RE = /^([01]\d|2[0-3]):([0-5]\d)\s*[-‐‑‒–—―]\s*([01]\d|2[0-3]):([0-5]\d)$/;
const SINGLE_TIME_RE = /^([01]?\d|2[0-3])(?::([0-5]\d))?$/;

function isValidTime(value) {
  return typeof value === 'string' && TIME_RE.test(value);
}

function toMinutes(value) {
  if (!isValidTime(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parsePeriod(period) {
  if (typeof period !== 'string') return null;
  const match = period.trim().match(PERIOD_RE);
  if (!match) return null;
  const start = toMinutes(match[1] + ':' + match[2]);
  const end = toMinutes(match[3] + ':' + match[4]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

function parseFlexiblePeriod(period) {
  if (typeof period !== 'string') return null;
  const match = period.trim().match(FLEXIBLE_PERIOD_RE);
  if (!match) return null;
  const start = toMinutes(match[1] + ':' + match[2]);
  const end = toMinutes(match[3] + ':' + match[4]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

function parseSingleTime(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(SINGLE_TIME_RE);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = match[2] === undefined ? 0 : Number(match[2]);
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) return null;
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function resolveSessionPeriod(period, duration) {
  const strict = parsePeriod(period);
  if (strict) return { start: strict.start, end: strict.end, exact: true };

  const flexible = parseFlexiblePeriod(period);
  if (flexible) return { start: flexible.start, end: flexible.end, exact: true };

  const durationMinutes = Number(duration);
  const hasDuration = Number.isFinite(durationMinutes) && durationMinutes > 0;

  const single = parseSingleTime(period);
  if (single !== null) {
    const end = single + (hasDuration ? durationMinutes : 30);
    return { start: single, end, exact: true };
  }

  return null;
}

async function getWorkHours() {
  try {
    const row = await Setting.findByPk(WORK_HOURS_KEY);
    let value = row && row.value;
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch (err) {
        value = null;
      }
    }
    if (
      value &&
      isValidTime(value.start) &&
      isValidTime(value.end) &&
      toMinutes(value.end) > toMinutes(value.start)
    ) {
      return { start: value.start, end: value.end };
    }
  } catch (err) {
    return { ...DEFAULT_WORK_HOURS };
  }
  return { ...DEFAULT_WORK_HOURS };
}

async function setWorkHours(start, end) {
  const value = { start, end };
  const row = await Setting.findByPk(WORK_HOURS_KEY);
  if (row) {
    await row.update({ value });
  } else {
    await Setting.create({ key: WORK_HOURS_KEY, value });
  }
  return { start, end };
}

module.exports = {
  SUPPORTED_DURATIONS,
  DEFAULT_WORK_HOURS,
  WORK_HOURS_KEY,
  isValidTime,
  toMinutes,
  formatMinutes,
  parsePeriod,
  parseFlexiblePeriod,
  parseSingleTime,
  resolveSessionPeriod,
  getWorkHours,
  setWorkHours
};
