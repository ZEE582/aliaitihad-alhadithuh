const harness = require('./test_helpers/harness');
const dates = require('./utils/dates');

let passed = 0;
let failed = 0;

function assert(condition, name) {
  if (condition) {
    console.log(`PASS ${name}`);
    passed += 1;
  } else {
    console.error(`FAIL ${name}`);
    failed += 1;
  }
}

function weekdayOf(dateIso) {
  const [year, month, day] = dateIso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function mostRecentWeekday(todayIso, weekday) {
  const diff = (weekdayOf(todayIso) - weekday + 7) % 7;
  return dates.addDays(todayIso, -diff);
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids } = ctx;
    const today = dates.projectToday();
    const day1 = dates.addDays(today, -2);
    const day2 = dates.addDays(today, -1);

    console.log(`\n[info] Asia/Hebron today = ${today}`);
    console.log(`[info] UTC today        = ${new Date().toISOString().slice(0, 10)}`);
    console.log(`[info] node local tz    = ${Intl.DateTimeFormat().resolvedOptions().timeZone}\n`);

    // ============ TIMEZONE (deterministic near-midnight case) ============
    const nearMidnight = new Date('2026-10-21T21:30:00.000Z');
    assert(
      dates.projectToday(nearMidnight) === '2026-10-22',
      '1. near midnight (UTC 21:30 = Hebron 00:30 next day) resolves to the Hebron calendar day'
    );
    assert(
      nearMidnight.toISOString().slice(0, 10) === '2026-10-21',
      '2. the same instant is still the previous UTC day (proves the two differ)'
    );
    assert(
      dates.projectMonth(nearMidnight).from === '2026-10-01' &&
        dates.projectMonth(nearMidnight).to === '2026-10-31',
      '3. project month range is the Hebron calendar month'
    );

    // ============ EFFECTIVE RECORD (authoritative wins) ============
    const teacherAbsence = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: day1,
      Status: 'Absent',
      Reason: 'sick'
    });
    assert(teacherAbsence.status === 201, '4. teacher records an absence = 201');

    const adminOverride = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: day1,
      Status: 'Present'
    });
    assert(adminOverride.status === 201, '5. admin records the same child/day = 201');

    const rawRows = await db(
      'SELECT AttendanceID, Status, recordedByRole FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ?',
      [ids.childA, day1]
    );
    assert(rawRows.length === 2, '6. both raw rows still exist in the database');

    const adminList = await http('GET', `/attendance?childId=${ids.childA}`, tokens.admin);
    const adminRows = (adminList.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === day1);
    assert(adminRows.length === 1, '7. admin GET returns one effective record per child/day');
    assert(
      adminRows[0]?.recordedByRole === 'admin' && adminRows[0]?.Status === 'Present',
      '8. the authoritative (admin) record wins over the teacher record'
    );

    const teacherList = await http('GET', `/attendance?childId=${ids.childA}`, tokens.teacherA);
    const teacherRows = (teacherList.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === day1);
    assert(teacherRows.length === 1, '9. teacher GET returns one effective record per child/day');

    const parentList = await http('GET', '/attendance', tokens.parentA);
    const parentRows = (parentList.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === day1);
    assert(parentRows.length === 1, '10. parent GET returns one effective record per child/day');

    const storedDate = await db(
      'SELECT DATE_FORMAT(AttendanceDate, "%Y-%m-%d") AS d FROM Attendances WHERE child_PersonID = ? LIMIT 1',
      [ids.childA]
    );
    assert(
      storedDate[0]?.d === day1,
      '11. the stored calendar day is not shifted by the datetime column'
    );

    const rangeDay1 = await http('GET', `/attendance/range?from=${day1}&to=${day1}`, tokens.parentA);
    const r1 = (rangeDay1.data?.days || []).find((d) => d.date === day1);
    assert(!!r1, '12. range returns the requested day under its exact date');
    assert(
      !!r1 && r1.total === 1 && r1.present === 1 && r1.absent === 0,
      '13. range counts use the effective record (present 1, absent 0)'
    );

    // ============ ABSENCE DAYS (authoritative list) ============
    await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: day2,
      Status: 'Absent',
      Reason: 'fever'
    });
    await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Present'
    });

    const month = dates.projectMonth();
    const absenceDays = await http(
      'GET',
      `/attendance/absence-days?childId=${ids.childA}&from=${month.from}&to=${month.to}`,
      tokens.parentA
    );
    assert(absenceDays.status === 200, '14. absence-days endpoint = 200 for the parent');
    const absenceList = absenceDays.data?.days || [];
    assert(
      absenceList.some((d) => d.date === day2 && d.status === 'Absent'),
      '15. absence-days lists the absence day under its exact date'
    );
    assert(
      !absenceList.some((d) => d.date === day1),
      '16. absence-days ignores the day overridden by the authoritative record'
    );
    assert(
      !absenceList.some((d) => d.date === today),
      '17. absence-days ignores present days'
    );

    const absenceAdmin = await http(
      'GET',
      `/attendance/absence-days?childId=${ids.childA}&from=${month.from}&to=${month.to}`,
      tokens.admin
    );
    assert(absenceAdmin.status === 200, '18. absence-days = 200 for the admin');

    const absenceOther = await http(
      'GET',
      `/attendance/absence-days?childId=${ids.childB}&from=${month.from}&to=${month.to}`,
      tokens.parentA
    );
    assert(absenceOther.status === 403, '19. parent cannot read another family child absence days = 403');

    const absenceTeacherOther = await http(
      'GET',
      `/attendance/absence-days?childId=${ids.childB}&from=${month.from}&to=${month.to}`,
      tokens.teacherA
    );
    assert(absenceTeacherOther.status === 403, '20. teacher cannot read a child outside their section = 403');

    const absenceTeacherOwn = await http(
      'GET',
      `/attendance/absence-days?childId=${ids.childA}&from=${month.from}&to=${month.to}`,
      tokens.teacherA
    );
    assert(absenceTeacherOwn.status === 200, '21. teacher can read own section child absence days = 200');

    // ============ TODAY BOUNDARY (Hebron, not UTC) ============
    const todayRange = await http('GET', `/attendance/range?from=${today}&to=${today}`, tokens.admin);
    assert(
      todayRange.data?.to === today,
      '22. range keeps the Asia/Hebron today as the upper bound'
    );

    const postToday = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childB,
      AttendanceDate: today,
      Status: 'Present'
    });
    assert(
      postToday.status === 201,
      '23. recording the Asia/Hebron today is accepted (not rejected as a future date)'
    );

    const postTomorrow = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childB,
      AttendanceDate: dates.addDays(today, 1),
      Status: 'Present'
    });
    assert(
      postTomorrow.status === 400 && postTomorrow.data?.code === 'future_date',
      '24. recording tomorrow is still rejected = 400 future_date'
    );

    const dayFilter = await http('GET', `/attendance?childId=${ids.childB}&date=${today}`, tokens.admin);
    assert(
      (dayFilter.data || []).length === 1,
      '25. filtering by the Hebron today returns the record of that exact day'
    );

    // ============ WEEKLY SCHEDULE ============
    await db(
      "INSERT INTO Subjects (Subject_name, level, semester, createdAt, updatedAt) VALUES ('Arabic', 'L1', 'S1', NOW(), NOW())"
    );
    const subject = await db('SELECT SubjectID FROM Subjects WHERE Subject_name = ? LIMIT 1', ['Arabic']);

    const friday = mostRecentWeekday(today, 5);
    const saturday = mostRecentWeekday(today, 6);
    const sunday = mostRecentWeekday(today, 0);

    await db(
      'INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, teacher_PersonID, Duration, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,NOW(),NOW())',
      [friday, 'الجمعة', '08:00 - 08:30', subject[0].SubjectID, ids.section1, ids.teacherA.personId, '30']
    );
    await db(
      'INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, teacher_PersonID, Duration, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,NOW(),NOW())',
      [saturday, 'السبت', '9', subject[0].SubjectID, ids.section1, ids.teacherA.personId, '45']
    );
    await db(
      'INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, teacher_PersonID, Duration, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,NOW(),NOW())',
      [sunday, 'الأحد', '08:00 - 08:30', subject[0].SubjectID, ids.section1, ids.teacherA.personId, '30']
    );
    await db(
      'INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, teacher_PersonID, Duration, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,NOW(),NOW())',
      [sunday, 'الأحد', '13:00 - 13:45', subject[0].SubjectID, ids.section1, ids.teacherA.personId, '45']
    );

    const schedule = await http('GET', `/teachers/${ids.teacherA.personId}/schedule`, tokens.admin);
    assert(schedule.status === 200, '26. teacher schedule = 200');
    const schedDays = schedule.data?.days || [];
    assert(schedDays.length === 7, '27. schedule returns seven day buckets');
    assert(
      schedDays.map((d) => d.day).join(',') ===
        'sunday,monday,tuesday,wednesday,thursday,friday,saturday',
      '28. schedule day buckets cover sunday..saturday in order'
    );

    const byDay = (key) => (schedDays.find((d) => d.day === key)?.sessions || []);
    assert(byDay('friday').length === 1, '29. the friday session is not dropped');
    assert(byDay('saturday').length === 1, '30. the saturday session is not dropped');
    assert(byDay('sunday').length === 2, '31. both sunday sessions are kept');
    assert(
      (schedule.data?.ignored || []).length === 0,
      '32. no valid session is reported as ignored'
    );

    const saturdaySession = byDay('saturday')[0];
    assert(
      saturdaySession && saturdaySession.startMinutes === 540 && saturdaySession.durationMinutes === 45,
      '33. a free text period falls back to its duration (09:00, 45 minutes)'
    );

    const sundaySessions = byDay('sunday');
    const outside = sundaySessions.find((s) => s.startMinutes === 780);
    assert(!!outside, '34. a session outside the work hours is still returned');
    assert(
      outside && outside.endMinutes === 825,
      '35. the out of hours session keeps its real start and end'
    );
  } finally {
    await ctx.stop();
  }
}

run()
  .catch((error) => {
    console.error('UNEXPECTED ERROR:', error && error.message ? error.message : error);
    failed += 1;
  })
  .finally(() => {
    console.log(`\nSummary: ${passed} Passed, ${failed} Failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
