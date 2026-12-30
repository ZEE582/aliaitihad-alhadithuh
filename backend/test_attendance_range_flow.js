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

function day(offset) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
  return d.toISOString().slice(0, 10);
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids } = ctx;

    const d1 = day(-5);
    const d2 = day(-4);
    const d3 = day(-3);

    const t1 = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: d1,
      Status: 'Present'
    });
    const t2 = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: d2,
      Status: 'Absent',
      Reason: 'sick'
    });
    const a3 = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: d3,
      Status: 'Late'
    });
    const t3 = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: d3,
      Status: 'Present'
    });
    assert(t1.status === 201 && t2.status === 201 && a3.status === 201 && t3.status === 201, '1. seeded past attendance records');

    const teacherRange = await http(
      'GET',
      `/attendance/range?from=${d1}&to=${day(-1)}`,
      tokens.teacherA
    );
    assert(teacherRange.status === 200 && Array.isArray(teacherRange.data.days), '2. teacher range = 200 with days array');
    assert(teacherRange.data.days.length === 3, '3. range returns the three past days');
    const rD1 = teacherRange.data.days.find((x) => x.date === d1);
    const rD2 = teacherRange.data.days.find((x) => x.date === d2);
    const rD3 = teacherRange.data.days.find((x) => x.date === d3);
    assert(!!rD1 && rD1.present === 1 && rD1.total === 1, '4. d1 summary: one Present, total 1');
    assert(!!rD2 && rD2.absent === 1 && rD2.total === 1, '5. d2 summary: one Absent, total 1');
    assert(!!rD3 && rD3.late === 1 && rD3.total === 1 && rD3.effectiveRole === 'admin', '6. d3 effective record is admin (Late), teacher overridden');

    const daysSorted = teacherRange.data.days.map((x) => x.date);
    assert(
      daysSorted[0] === d3 && daysSorted[daysSorted.length - 1] === d1,
      '7. days are sorted newest first'
    );

    const narrowRange = await http(
      'GET',
      `/attendance/range?from=${d2}&to=${d3}`,
      tokens.teacherA
    );
    assert(narrowRange.status === 200 && narrowRange.data.days.length === 2, '8. narrow range returns only 2 days');
    assert(
      !narrowRange.data.days.find((x) => x.date === d1),
      '9. narrow range excludes out-of-range day'
    );

    const invalidRange = await http(
      'GET',
      `/attendance/range?from=${d3}&to=${d1}`,
      tokens.teacherA
    );
    assert(invalidRange.status === 400 && invalidRange.data.code === 'invalid_range', '10. reversed range = 400 invalid_range');

    const missingRange = await http('GET', '/attendance/range?from=' + d1, tokens.teacherA);
    assert(missingRange.status === 400, '11. missing to date = 400');

    const futurePost = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childC,
      AttendanceDate: day(5),
      Status: 'Present'
    });
    assert(futurePost.status === 400 && futurePost.data.code === 'future_date', '12. future attendance POST = 400 future_date');

    const teacherEditOwn = await http('PUT', `/attendance/${t2.data.AttendanceID}`, tokens.teacherA, {
      Status: 'Late'
    });
    assert(teacherEditOwn.status === 200 && teacherEditOwn.data.Status === 'Late', '13. teacher edits own past record = 200');
    assert(
      String(teacherEditOwn.data.AttendanceDate).slice(0, 10) === d2,
      '14. edited past record keeps its date'
    );

    const teacherEditOwnFuture = await http('PUT', `/attendance/${t2.data.AttendanceID}`, tokens.teacherA, {
      AttendanceDate: day(4)
    });
    assert(
      teacherEditOwnFuture.status === 400 && teacherEditOwnFuture.data.code === 'future_date',
      '15. moving a record to a future date = 400 future_date'
    );

    const teacherEditAdmin = await http('PUT', `/attendance/${a3.data.AttendanceID}`, tokens.teacherA, {
      Status: 'Present'
    });
    assert(
      teacherEditAdmin.status === 403 && teacherEditAdmin.data.code === 'wrong_record_role',
      '16. teacher cannot edit admin record = 403 wrong_record_role'
    );

    const adminEditTeacher = await http('PUT', `/attendance/${t1.data.AttendanceID}`, tokens.admin, {
      Status: 'Absent'
    });
    assert(
      adminEditTeacher.status === 403 && adminEditTeacher.data.code === 'wrong_record_role',
      '17. admin cannot edit teacher record = 403 wrong_record_role'
    );

    const secretaryRange = await http(
      'GET',
      `/attendance/range?from=${d1}&to=${day(-1)}`,
      tokens.secretary
    );
    assert(secretaryRange.status === 200, '18. secretary can read range = 200');
    const secD3 = (secretaryRange.data.days || []).find((x) => x.date === d3);
    assert(!!secD3 && secD3.total === 1 && secD3.effectiveRole === 'admin', '19. secretary sees one effective record for d3 (admin)');

    const secretaryEdit = await http('PUT', `/attendance/${t1.data.AttendanceID}`, tokens.secretary, {
      Status: 'Absent'
    });
    assert(secretaryEdit.status === 403, '20. secretary cannot edit attendance = 403');

    const parentRange = await http(
      'GET',
      `/attendance/range?from=${d1}&to=${day(-1)}`,
      tokens.parentA
    );
    assert(parentRange.status === 200, '21. parent can read own-child range = 200');
    assert((parentRange.data.days || []).length === 3, '22. parent sees three days for own child');
    const parentD3 = (parentRange.data.days || []).find((x) => x.date === d3);
    assert(!!parentD3 && parentD3.total === 1 && parentD3.effectiveRole === 'admin', '23. parent sees effective (admin) record for d3');

    const parentEdit = await http('PUT', `/attendance/${t1.data.AttendanceID}`, tokens.parentA, {
      Status: 'Absent'
    });
    assert(parentEdit.status === 403, '24. parent cannot edit attendance = 403');

    const parentOther = await http(
      'GET',
      `/attendance/range?from=${d1}&to=${day(-1)}&childId=${ids.childB}`,
      tokens.parentA
    );
    assert(parentOther.status === 403, '25. parent cannot query another family child range = 403');

    const teacherNoAccess = await http(
      'GET',
      `/attendance/range?from=${d1}&to=${day(-1)}&childId=${ids.childB}`,
      tokens.teacherA
    );
    assert(teacherNoAccess.status === 403, '26. teacher cannot query child outside own section = 403');

    const futureRange = await http(
      'GET',
      `/attendance/range?from=${day(2)}&to=${day(6)}`,
      tokens.admin
    );
    assert(futureRange.status === 200 && futureRange.data.days.length === 0, '27. future-only range returns no days');
    assert(futureRange.data.to <= day(0), '28. future range clamps to today');

    const arabicRange = await http(
      'GET',
      `/attendance/range?from=${encodeURIComponent(d1.replace(/\d/g, (x) => '٠١٢٣٤٥٦٧٨٩'[Number(x)]))}&to=${day(-1)}`,
      tokens.admin
    );
    assert(arabicRange.status === 200 && arabicRange.data.days.length === 3, '29. Arabic-Indic digits in range params are normalized');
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
