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

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids } = ctx;
    const today = new Date().toISOString().slice(0, 10);

    async function countAttendanceByRole(childId, role) {
      const rows = await db(
        'SELECT COUNT(*) AS c FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ? AND recordedByRole = ?',
        [childId, today, role]
      );
      return Number(rows[0].c);
    }

    async function attendanceStatus(childId) {
      const rows = await db(
        'SELECT Status FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ? AND recordedByRole = ? LIMIT 1',
        [childId, today, 'admin']
      );
      return rows[0] ? rows[0].Status : null;
    }

    assert((await http('POST', '/attendance', null, { child_PersonID: ids.childA, Status: 'Present' })).status === 401, '1. POST attendance without token = 401');

    const unplaced = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childC,
      AttendanceDate: today,
      Status: 'Present'
    });
    assert(unplaced.status === 201, '2. admin can record attendance for a child without class/section');

    const placedA = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Present'
    });
    assert(placedA.status === 201, '3. admin can record attendance for child in teacherA section');

    const placedB = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childB,
      AttendanceDate: today,
      Status: 'Late'
    });
    assert(placedB.status === 201, '4. admin can record attendance for child in teacherB section');

    const teacherList = await http('GET', '/attendance', tokens.teacherA);
    const teacherRecords = Array.isArray(teacherList.data) ? teacherList.data : [];
    assert(
      teacherList.status === 200 && teacherRecords.some((row) => row.child_PersonID === ids.childA),
      '5. teacherA sees the record created by admin for her section'
    );
    assert(
      !teacherRecords.some((row) => row.child_PersonID === ids.childB),
      '6. teacherA does not see other section records'
    );

    const teacherOther = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childB,
      AttendanceDate: today,
      Status: 'Present'
    });
    assert(teacherOther.status === 403, '7. teacher cannot record for a child of another section = 403');

    const teacherOwn = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Late'
    });
    assert(teacherOwn.status === 201, '8. teacher can record for her own section child');

    const secretaryWrite = await http('POST', '/attendance', tokens.secretary, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Present'
    });
    assert(secretaryWrite.status === 403, '9. secretary POST attendance = 403 (read-only)');

    const parentWrite = await http('POST', '/attendance', tokens.parentA, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Present'
    });
    assert(parentWrite.status === 403, '10. parent POST attendance = 403 (read-only)');

    const secretaryRead = await http('GET', '/attendance', tokens.secretary);
    assert(secretaryRead.status === 200, '11. secretary GET attendance = 200 (read-only allowed)');

    await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Present'
    });
    await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: today,
      Status: 'Absent'
    });
    assert((await countAttendanceByRole(ids.childA, 'admin')) === 1, '12. admin recording twice for same child/day keeps one admin record (upsert)');
    assert((await attendanceStatus(ids.childA)) === 'Absent', '13. latest recorded status wins for the same recorder role');

    const persisted = await http('GET', '/attendance', tokens.admin);
    assert(
      persisted.status === 200 &&
        Array.isArray(persisted.data) &&
        persisted.data.some((row) => row.child_PersonID === ids.childA && String(row.Status) === 'Absent'),
      '14. saved record persists on a fresh GET (reload)'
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
