const PROJECT_TIMEZONE = process.env.PROJECT_TIMEZONE || 'Asia/Hebron';

function formatPartsInZone(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PROJECT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function projectToday(now = new Date()) {
  return formatPartsInZone(now);
}

function projectMonth(now = new Date()) {
  const today = projectToday(now);
  const [year, month] = today.split('-').map(Number);
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    month: prefix,
    from: `${prefix}-01`,
    to: `${prefix}-${String(lastDay).padStart(2, '0')}`
  };
}

function attendanceDayKey(value) {
  if (value == null) return '';
  if (value instanceof Date) return formatPartsInZone(value);
  return String(value).slice(0, 10);
}

function addDays(dateIso, days) {
  const [year, month, day] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

module.exports = {
  PROJECT_TIMEZONE,
  projectToday,
  projectMonth,
  attendanceDayKey,
  addDays
};
