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

const today = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Hebron',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date());

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids } = ctx;
    const date = today();

    const teacherPost = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: date,
      Status: 'Present'
    });
    assert(teacherPost.status === 201, '1. teacher records attendance = 201');
    assert(teacherPost.data?.recordedByRole === 'teacher', '2. teacher record is tagged recordedByRole=teacher');

    const adminPost = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: date,
      Status: 'Absent',
      Reason: 'sick'
    });
    assert(adminPost.status === 201, '3. admin records attendance for same child/day = 201 (second record)');
    assert(adminPost.data?.recordedByRole === 'admin', '4. admin record is tagged recordedByRole=admin');

    const rows = await db(
      'SELECT AttendanceID, Status, recordedByRole FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ? ORDER BY recordedByRole',
      [ids.childA, date]
    );
    assert(rows.length === 2, '5. exactly two rows exist for the child/day');

    const teacherRow = rows.find((r) => r.recordedByRole === 'teacher');
    const adminRow = rows.find((r) => r.recordedByRole === 'admin');
    assert(teacherRow?.Status === 'Present', '6. teacher row keeps its own status (Present)');
    assert(adminRow?.Status === 'Absent', '7. admin row has its own status (Absent)');

    const teacherPost2 = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: date,
      Status: 'Late'
    });
    assert(teacherPost2.status === 201, '8. teacher re-recording same day = 201 (upsert own record)');
    const rowsAfterUpsert = await db(
      'SELECT Status, recordedByRole FROM Attendances WHERE child_PersonID = ? AND DATE(AttendanceDate) = ?',
      [ids.childA, date]
    );
    assert(rowsAfterUpsert.length === 2, '9. still exactly two rows (teacher upsert did not add a third)');
    assert(
      rowsAfterUpsert.find((r) => r.recordedByRole === 'teacher')?.Status === 'Late',
      '10. teacher upsert updated the teacher row status'
    );

    const adminEditTeacher = await http('PUT', `/attendance/${teacherRow.AttendanceID}`, tokens.admin, {
      Status: 'Absent'
    });
    assert(
      adminEditTeacher.status === 403 && adminEditTeacher.data?.code === 'wrong_record_role',
      '11. admin cannot modify a teacher record = 403 wrong_record_role'
    );

    const teacherEditAdmin = await http('PUT', `/attendance/${adminRow.AttendanceID}`, tokens.teacherA, {
      Status: 'Present'
    });
    assert(
      teacherEditAdmin.status === 403 && teacherEditAdmin.data?.code === 'wrong_record_role',
      '12. teacher cannot modify an admin record = 403 wrong_record_role'
    );

    const adminGet = await http('GET', `/attendance?childId=${ids.childA}`, tokens.admin);
    const adminDateRows = (adminGet.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(adminDateRows.length === 1, '13. admin GET returns one effective record per child/day');
    assert(adminDateRows[0]?.recordedByRole === 'admin', '14. the effective record for admin is the authoritative one');

    const teacherGet = await http('GET', `/attendance?childId=${ids.childA}`, tokens.teacherA);
    const teacherDateRows = (teacherGet.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(teacherDateRows.length === 1, '15. teacher GET returns one effective record per child/day');
    assert(teacherDateRows[0]?.recordedByRole === 'admin', '16. the effective record for teacher is the authoritative one');

    const secretaryGet = await http('GET', `/attendance?childId=${ids.childA}`, tokens.secretary);
    const secDateRows = (secretaryGet.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(secDateRows.length === 1, '17. secretary GET returns only the effective record (one)');
    assert(secDateRows[0]?.recordedByRole === 'admin', '18. secretary effective record is the admin one');

    const parentGet = await http('GET', '/attendance', tokens.parentA);
    const parentDateRows = (parentGet.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(parentDateRows.length === 1 && parentDateRows[0]?.recordedByRole === 'admin', '19. parent sees only the effective (admin) record');

    const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const futurePost = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childC,
      AttendanceDate: futureDate,
      Status: 'Present'
    });
    assert(futurePost.status === 400 && futurePost.data?.code === 'future_date', '20. future attendance date = 400 future_date');

    const childBAdmin = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childB,
      AttendanceDate: date,
      Status: 'Present'
    });
    assert(childBAdmin.status === 201, '21. admin records childB = 201 (effective without teacher record)');

    const childBTeacher = await http('POST', '/attendance', tokens.teacherB, {
      child_PersonID: ids.childB,
      AttendanceDate: date,
      Status: 'Absent'
    });
    assert(childBTeacher.status === 201, '22. teacher records childB too = 201');

    const childBSecretary = await http('GET', `/attendance?childId=${ids.childB}`, tokens.secretary);
    const childBRows = (childBSecretary.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(childBRows.length === 1 && childBRows[0]?.recordedByRole === 'admin', '23. secretary effective prefers admin when both exist');

    const stats = await http('GET', '/dashboard/stats', tokens.admin);
    assert(stats.status === 200, '24. dashboard stats = 200');
    assert(stats.data?.attendanceToday?.total === 2, '25. dashboard today total counts one effective record per child (2)');
    assert(stats.data?.attendanceToday?.present === 1, '26. dashboard present count uses effective records (childB admin Present)');
    assert(stats.data?.attendanceToday?.absent === 1, '27. dashboard absent count uses effective records (childA admin Absent), ignoring overridden teacher values');
    assert(stats.data?.attendanceToday?.rate === 50, '28. dashboard attendance rate reflects effective records (50%)');

    const teacherDelete = await http('DELETE', `/attendance/${teacherRow.AttendanceID}`, tokens.teacherA);
    assert(teacherDelete.status === 403, '29. teacher cannot delete attendance = 403');

    const adminDelete = await http('DELETE', `/attendance/${adminRow.AttendanceID}`, tokens.admin);
    assert(adminDelete.status === 200, '30. admin deletes the admin record = 200');

    const afterDelete = await http('GET', `/attendance?childId=${ids.childA}`, tokens.secretary);
    const afterDeleteRows = (afterDelete.data || []).filter((r) => String(r.AttendanceDate).slice(0, 10) === date);
    assert(afterDeleteRows.length === 1 && afterDeleteRows[0]?.recordedByRole === 'teacher', '31. effective falls back to teacher record after admin record deleted');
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
    console.log(`Summary: ${passed} Passed, ${failed} Failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
