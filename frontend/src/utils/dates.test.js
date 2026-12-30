import {
  toLatinDigits,
  latinText,
  latinizeDeep,
  formatNumber,
  formatDate,
  formatTime,
  formatDateTime,
  formatShortDate,
  formatLongDate,
  formatClock,
  formatTodayIso,
  formatIsoDate,
  formatPeriodLabel,
} from "./dates";

const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;

const assertNoArabicDigits = (value, label) => {
  expect(ARABIC_INDIC.test(String(value))).toBe(false);
};

test("toLatinDigits converts Arabic-Indic digits", () => {
  expect(toLatinDigits("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669")).toBe("0123456789");
  expect(toLatinDigits("\u06f0\u06f1\u06f2\u06f3\u06f4\u06f5\u06f6\u06f7\u06f8\u06f9")).toBe("0123456789");
  expect(toLatinDigits("2021-\u0660\u0661-15")).toBe("2021-01-15");
});

test("latinText leaves non-digit text untouched", () => {
  expect(latinText("\u0645\u062f\u0631\u0633\u0629 \u0665\u0660\u0661")).toBe("\u0645\u062f\u0631\u0633\u0629 501");
  expect(latinText(null)).toBeNull();
  expect(latinText(undefined)).toBeUndefined();
});

test("latinizeDeep converts every nested string", () => {
  const input = {
    name: "\u0623\u0633\u0645 \u0660\u0661\u0662",
    nested: { phone: "\u0660\u0665\u0669\u0661\u0662\u0663\u0664\u0665\u0666\u0667", count: 12 },
    list: [{ id: "\u0661\u0662\u0663" }, "\u0664\u0665"],
  };
  const out = latinizeDeep(input);
  expect(out.name).toBe("\u0623\u0633\u0645 012");
  expect(out.nested.phone).toBe("0591234567");
  expect(out.nested.count).toBe(12);
  expect(out.list[0].id).toBe("123");
  expect(out.list[1]).toBe("45");
});

test("formatNumber produces latin digits only", () => {
  assertNoArabicDigits(formatNumber(1234567), "formatNumber plain");
  assertNoArabicDigits(formatNumber("\u0661\u0662\u0663"), "formatNumber arabic input");
  expect(formatNumber(1234567)).toBe("1,234,567");
});

test("formatDate and formatTime produce latin digits only", () => {
  const iso = "2026-01-04T12:30:00.000Z";
  assertNoArabicDigits(formatDate(iso), "formatDate");
  assertNoArabicDigits(formatTime(iso), "formatTime");
  assertNoArabicDigits(formatDateTime(iso), "formatDateTime");
  assertNoArabicDigits(formatShortDate(iso), "formatShortDate");
  assertNoArabicDigits(formatLongDate(iso), "formatLongDate");
  assertNoArabicDigits(formatClock(iso), "formatClock");
});

test("formatTodayIso and formatIsoDate return latin ISO dates", () => {
  const iso = formatTodayIso(new Date("2026-01-04T12:00:00.000Z"));
  expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  assertNoArabicDigits(iso, "formatTodayIso");
  assertNoArabicDigits(formatIsoDate(new Date("2026-01-04T12:00:00.000Z")), "formatIsoDate");
});

test("formatPeriodLabel normalizes free-text periods", () => {
  expect(formatPeriodLabel("\u0660\u0668:\u0660\u0660 - \u0660\u0669:\u0660\u0660")).toBe("08:00 - 09:00");
  assertNoArabicDigits(formatPeriodLabel("\u0660\u0668:\u0660\u0660 - \u0660\u0669:\u0660\u0660"), "formatPeriodLabel");
  expect(formatPeriodLabel("")).toBe("");
});
