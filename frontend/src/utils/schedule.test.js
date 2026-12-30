import {
  buildScheduleRows,
  computeScheduleAxis,
  getSessionBox,
} from "./schedule";

test("buildScheduleRows keeps every day, including the empty ones", () => {
  const rows = buildScheduleRows([
    { day: "sunday", sessions: [{ SessionID: 1 }] },
    { day: "friday", sessions: [{ SessionID: 2 }] },
  ]);

  expect(rows).toHaveLength(7);
  expect(rows.map((row) => row.day)).toEqual([
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ]);
  expect(rows[0].sessions).toHaveLength(1);
  expect(rows[1].sessions).toHaveLength(0);
  expect(rows[5].sessions).toHaveLength(1);
  expect(rows[6].sessions).toHaveLength(0);
});

test("buildScheduleRows survives a missing payload", () => {
  const rows = buildScheduleRows(undefined);
  expect(rows).toHaveLength(7);
  expect(rows.every((row) => row.sessions.length === 0)).toBe(true);
});

test("computeScheduleAxis covers sessions outside the work hours", () => {
  const rows = buildScheduleRows([
    {
      day: "sunday",
      sessions: [
        { startMinutes: 780, endMinutes: 825 },
        { startMinutes: 480, endMinutes: 510 },
      ],
    },
  ]);

  const axis = computeScheduleAxis({ start: "08:00", end: "12:00" }, rows);

  expect(axis.startMinutes).toBe(480);
  expect(axis.endMinutes).toBe(825);
  expect(axis.totalMinutes).toBe(345);
  expect(axis.ticks[0]).toBe(480);
  expect(axis.ticks[axis.ticks.length - 1]).toBe(480 + 60 * 5);
});

test("computeScheduleAxis falls back to sane work hours", () => {
  const axis = computeScheduleAxis(null, buildScheduleRows([]));
  expect(axis.startMinutes).toBe(480);
  expect(axis.endMinutes).toBe(720);
  expect(axis.totalMinutes).toBe(240);
});

test("getSessionBox places a session inside the axis", () => {
  const axis = { startMinutes: 480, endMinutes: 720, totalMinutes: 240 };
  const box = getSessionBox({ startMinutes: 480, endMinutes: 510 }, axis);

  expect(box.right).toBe(0);
  expect(box.width).toBeCloseTo((30 / 240) * 100, 5);
  expect(box.label).toBe("08:00");
});

test("getSessionBox keeps a session that starts before the work hours visible", () => {
  const axis = { startMinutes: 480, endMinutes: 720, totalMinutes: 240 };
  const box = getSessionBox({ startMinutes: 450, endMinutes: 480 }, axis);

  expect(box.right).toBe(0);
  expect(box.width).toBeGreaterThan(0);
});

test("getSessionBox returns null when the session has no readable time", () => {
  const axis = { startMinutes: 480, endMinutes: 720, totalMinutes: 240 };
  expect(getSessionBox({ startMinutes: null, durationMinutes: 45 }, axis)).toBeNull();
});

test("getSessionBox falls back to the duration when the end is unknown", () => {
  const axis = { startMinutes: 480, endMinutes: 720, totalMinutes: 240 };
  const box = getSessionBox({ startMinutes: 540, durationMinutes: 45 }, axis);

  expect(box.right).toBeCloseTo((60 / 240) * 100, 5);
  expect(box.width).toBeCloseTo((45 / 240) * 100, 5);
});
