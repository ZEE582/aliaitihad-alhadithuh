const harness = require('./test_helpers/harness');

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

function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hebron',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function pastDay(offset) {
  const d = new Date(`${today()}T12:00:00`);
  d.setDate(d.getDate() + offset);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hebron',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids, creds, baseUrl } = ctx;
    const date = today();

    // 1. record attendance as teacher
    const post1 = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: date,
      Status: 'Present'
    });
    assert(post1.status === 201, '1. teacher records attendance = 201');

    // 2. refresh (GET) shows the saved record
    const get1 = await http('GET', `/attendance?childId=${ids.childA}`, tokens.teacherA);
    const dayRows1 = (get1.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(dayRows1.length === 1 && dayRows1[0].Status === 'Present', '2. refresh: saved record is visible');

    // 3. record same child/day/role again -> must still be one row
    const post2 = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: date,
      Status: 'Late'
    });
    assert(post2.status === 201, '3. teacher re-records same day = 201 (upsert)');
    const dbRows = await db(
      'SELECT AttendanceID, Status FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ? AND recordedByRole = ?',
      [ids.childA, date, 'teacher']
    );
    assert(dbRows.length === 1, '4. only ONE teacher row exists for child/day (no duplicate)');
    assert(dbRows[0].Status === 'Late', '5. upsert updated the existing row status');

    // 4. logout + login (fresh token) -> record still visible
    const login = await http('POST', '/auth/login', null, {
      username: creds.teacherA.username,
      password: creds.teacherA.password
    });
    assert(login.status === 200 && !!login.data.token, '6. teacher can log in again = 200');
    const get2 = await http('GET', `/attendance?childId=${ids.childA}`, login.data.token);
    const dayRows2 = (get2.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(dayRows2.length === 1 && dayRows2[0].Status === 'Late', '7. after logout/login: saved record still visible');

    // 5. admin records for same child/day -> second (admin) record
    const adminPost = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: date,
      Status: 'Absent',
      Reason: 'sick'
    });
    assert(adminPost.status === 201 && adminPost.data.recordedByRole === 'admin', '8. admin records = 201 (own role row)');
    const bothRows = await db(
      'SELECT recordedByRole FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ?',
      [ids.childA, date]
    );
    assert(bothRows.length === 2, '9. exactly two rows (one per role)');

    // 6. past day
    const past = pastDay(-2);
    await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: past,
      Status: 'Present'
    });

    // 7. range for admin includes teacher + admin records
    const adminRange = await http('GET', `/attendance/range?from=${past}&to=${date}`, tokens.admin);
    assert(adminRange.status === 200 && adminRange.data.days.length === 2, '10. admin range returns both days');
    const adminToday = adminRange.data.days.find((d) => d.date === date);
    assert(!!adminToday, '11. admin range includes today');
    assert(!!adminToday.teacherRecord && adminToday.teacherRecord.total === 1, '12. admin range exposes teacher record summary');
    assert(!!adminToday.adminRecord && adminToday.adminRecord.total === 1, '13. admin range exposes admin record summary');
    assert(adminToday.effectiveRole === 'admin' && adminToday.total === 1, '14. admin range effective = admin, summary total 1');

    // 8. secretary sees only effective, no per-role records
    const secRange = await http('GET', `/attendance/range?from=${past}&to=${date}`, tokens.secretary);
    const secToday = (secRange.data.days || []).find((d) => d.date === date);
    assert(!!secToday && secToday.total === 1 && secToday.effectiveRole === 'admin', '15. secretary range effective only (admin)');
    assert(secToday.teacherRecord === undefined && secToday.adminRecord === undefined, '16. secretary range hides per-role records');

    // 9. parent sees only effective for own child
    const parentRange = await http('GET', `/attendance/range?from=${past}&to=${date}`, tokens.parentA);
    const parToday = (parentRange.data.days || []).find((d) => d.date === date);
    assert(!!parToday && parToday.total === 1 && parToday.effectiveRole === 'admin', '17. parent range effective only (admin)');
    assert(parToday.teacherRecord === undefined && parToday.adminRecord === undefined, '18. parent range hides per-role records');

    // 10. future rejected
    const futurePost = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childC,
      AttendanceDate: pastDay(4),
      Status: 'Present'
    });
    assert(futurePost.status === 400 && futurePost.data.code === 'future_date', '19. future record = 400 future_date');

    // 11. secretary/parent read-only
    const secEdit = await http('PUT', `/attendance/${post2.data.AttendanceID}`, tokens.secretary, { Status: 'Absent' });
    assert(secEdit.status === 403, '20. secretary cannot edit attendance = 403');
    const parentEdit = await http('PUT', `/attendance/${post2.data.AttendanceID}`, tokens.parentA, { Status: 'Absent' });
    assert(parentEdit.status === 403, '21. parent cannot edit attendance = 403');

    // 12. teacher edits a past record (allowed role)
    const pastRows = await db(
      'SELECT AttendanceID FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ? AND recordedByRole = ?',
      [ids.childA, past, 'teacher']
    );
    const pastEdit = await http('PUT', `/attendance/${pastRows[0].AttendanceID}`, tokens.teacherA, { Status: 'Late' });
    assert(pastEdit.status === 200 && pastEdit.data.Status === 'Late', '22. teacher edits own past record = 200');

    // 13. teacher cannot edit admin record
    const adminRow = await db(
      'SELECT AttendanceID FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ? AND recordedByRole = ?',
      [ids.childA, date, 'admin']
    );
    const crossEdit = await http('PUT', `/attendance/${adminRow[0].AttendanceID}`, tokens.teacherA, { Status: 'Present' });
    assert(crossEdit.status === 403 && crossEdit.data.code === 'wrong_record_role', '23. teacher cannot edit admin record = 403');

    // 14. unique index present in DB
    const idx = await db("SHOW INDEX FROM Attendances WHERE Key_name = 'uq_att_child_date_role'");
    assert(idx.length === 3 && idx.every((r) => Number(r.Non_unique) === 0), '24. unique index (child,date,role) is applied');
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
