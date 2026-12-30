import { toMinutes, formatMinutes } from "./dates";

export const SCHEDULE_DAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

const DEFAULT_WORK_HOURS = { start: "08:00", end: "12:00" };

export function buildScheduleRows(days) {
  const source = Array.isArray(days) ? days : [];
  return SCHEDULE_DAYS.map((day) => {
    const found = source.find((item) => item && item.day === day);
    return {
      day,
      sessions: found && Array.isArray(found.sessions) ? found.sessions : [],
    };
  });
}

export function computeScheduleAxis(workHours, rows) {
  const hours = workHours || DEFAULT_WORK_HOURS;
  let start = toMinutes(hours.start);
  let end = toMinutes(hours.end);
  if (start === null) start = toMinutes(DEFAULT_WORK_HOURS.start);
  if (end === null) end = toMinutes(DEFAULT_WORK_HOURS.end);
  if (start === null) start = 0;
  if (end === null || end <= start) end = start + 240;

  const list = Array.isArray(rows) ? rows : [];
  list.forEach((row) => {
    const sessions = row && Array.isArray(row.sessions) ? row.sessions : [];
    sessions.forEach((session) => {
      const sessionStart = Number(session.startMinutes);
      const sessionEnd = Number(session.endMinutes);
      if (Number.isFinite(sessionStart) && sessionStart < start) start = sessionStart;
      if (Number.isFinite(sessionEnd) && sessionEnd > end) end = sessionEnd;
    });
  });

  const total = Math.max(1, end - start);
  const ticks = [];
  for (let m = start; m < end; m += 60) ticks.push(m);

  return { startMinutes: start, endMinutes: end, totalMinutes: total, ticks };
}

export function getSessionBox(session, axis) {
  const start = session?.startMinutes == null ? NaN : Number(session.startMinutes);
  const end = session?.endMinutes == null ? NaN : Number(session.endMinutes);
  const duration = session?.durationMinutes == null ? NaN : Number(session.durationMinutes);
  const total = axis.totalMinutes;

  if (!Number.isFinite(start)) return null;

  const hasEnd = Number.isFinite(end) && end > start;
  const length = hasEnd
    ? end - start
    : Number.isFinite(duration) && duration > 0
    ? duration
    : 30;

  const rawRight = ((start - axis.startMinutes) / total) * 100;
  const rawWidth = (length / total) * 100;

  const right = Math.min(100, Math.max(0, rawRight));
  const width = Math.min(100 - right, Math.max(4, rawWidth));

  return { right, width, label: formatMinutes(start) };
}
