import { strings as S } from "../constants/strings";

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC_INDIC_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const LTR_LOCALE = "ar-u-nu-latn";
const ISO_LOCALE = "en-CA";
const APP_TIMEZONE = "Asia/Hebron";

export function toLatinDigits(value) {
  if (value === null || value === undefined) return value;
  return String(value).replace(/[٠-٩۰-۹]/g, (ch) => {
    const ai = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (ai !== -1) return String(ai);
    const eai = EASTERN_ARABIC_INDIC_DIGITS.indexOf(ch);
    if (eai !== -1) return String(eai);
    return ch;
  });
}

export function latinText(value) {
  if (value === null || value === undefined) return value;
  return toLatinDigits(value);
}

export function latinizeDeep(value) {
  if (typeof value === "string") return toLatinDigits(value);
  if (Array.isArray(value)) return value.map(latinizeDeep);
  if (value && typeof value === "object") {
    const out = {};
    Object.keys(value).forEach((key) => {
      out[key] = latinizeDeep(value[key]);
    });
    return out;
  }
  return value;
}

export function formatNumber(value, options = {}) {
  if (value === null || value === undefined || value === "") {
    return S.common.notSpecified;
  }
  const numeric = typeof value === "number" ? value : Number(toLatinDigits(value));
  if (Number.isNaN(numeric)) return toLatinDigits(value);
  try {
    return new Intl.NumberFormat(LTR_LOCALE, options).format(numeric);
  } catch {
    return String(numeric);
  }
}

export function formatDate(value, options = {}) {
  if (!value) return S.common.notSpecified;
  try {
    return new Intl.DateTimeFormat(LTR_LOCALE, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: APP_TIMEZONE,
      ...options,
    }).format(new Date(value));
  } catch {
    return S.common.notSpecified;
  }
}

export function formatTime(value, options = {}) {
  if (!value) return S.common.notSpecified;
  try {
    return new Intl.DateTimeFormat(LTR_LOCALE, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: APP_TIMEZONE,
      ...options,
    }).format(new Date(value));
  } catch {
    return S.common.notSpecified;
  }
}

export function formatDateTime(value, options = {}) {
  if (!value) return S.common.notSpecified;
  try {
    return new Intl.DateTimeFormat(LTR_LOCALE, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: APP_TIMEZONE,
      ...options,
    }).format(new Date(value));
  } catch {
    return S.common.notSpecified;
  }
}

export function formatShortDate(value, options = {}) {
  if (!value) return S.common.notSpecified;
  try {
    return new Intl.DateTimeFormat(LTR_LOCALE, {
      day: "numeric",
      month: "short",
      timeZone: APP_TIMEZONE,
      ...options,
    }).format(new Date(value));
  } catch {
    return S.common.notSpecified;
  }
}

export function formatLongDate(value, options = {}) {
  if (!value) return S.common.notSpecified;
  try {
    return new Intl.DateTimeFormat(LTR_LOCALE, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: APP_TIMEZONE,
      ...options,
    }).format(new Date(value));
  } catch {
    return S.common.notSpecified;
  }
}

export function formatClock(value, options = {}) {
  if (!value) return S.common.notSpecified;
  try {
    return new Intl.DateTimeFormat(LTR_LOCALE, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: APP_TIMEZONE,
      ...options,
    }).format(new Date(value));
  } catch {
    return S.common.notSpecified;
  }
}

export function formatTodayIso(date = new Date()) {
  try {
    return new Intl.DateTimeFormat(ISO_LOCALE, {
      timeZone: APP_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}

export function formatIsoDate(date) {
  return formatTodayIso(date);
}

export function isoToLocalDate(isoValue) {
  if (typeof isoValue !== "string") return null;
  const match = isoValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function formatPeriodLabel(period) {
  if (period === null || period === undefined || period === "") return "";
  return toLatinDigits(period);
}

export function formatJoinDate(value) {
  return formatDate(value);
}

export function toMinutes(value) {
  if (typeof value !== "string") return null;
  const parts = toLatinDigits(value).trim().split(":");
  if (parts.length !== 2) return null;
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutes(totalMinutes) {
  const total = Number(totalMinutes);
  if (!Number.isFinite(total)) return "";
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function formatMonthRange(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat(ISO_LOCALE, {
      timeZone: APP_TIMEZONE,
      year: "numeric",
      month: "2-digit",
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type).value;
    const year = get("year");
    const month = get("month");
    const lastDay = new Date(
      Date.UTC(Number(year), Number(month), 0)
    ).getUTCDate();
    const prefix = `${year}-${month}`;
    return {
      month: prefix,
      from: `${prefix}-01`,
      to: `${prefix}-${String(lastDay).padStart(2, "0")}`,
    };
  } catch {
    const pad = (n) => String(n).padStart(2, "0");
    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const lastDay = new Date(Date.UTC(year, Number(month), 0)).getUTCDate();
    return {
      month: `${year}-${month}`,
      from: `${year}-${month}-01`,
      to: `${year}-${month}-${String(lastDay).padStart(2, "0")}`,
    };
  }
}
