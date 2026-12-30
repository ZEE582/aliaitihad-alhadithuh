const harness = require('./test_helpers/harness');
const { toLatinDigits } = require('./utils/digits');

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

function helou(offsetDays) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays));
  return d.toISOString().slice(0, 10);
}

function toArabicIndic(str) {
  const map = '٠١٢٣٤٥٦٧٨٩';
  return String(str).replace(/\d/g, (d) => map[Number(d)]);
}

function hasArabicIndic(str) {
  return /[٠-٩۰-۹]/.test(String(str));
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids } = ctx;

    assert(toLatinDigits('٠١٢٣٤٥٦٧٨٩') === '0123456789', '1. toLatinDigits converts Arabic-Indic digits');
    assert(toLatinDigits('۰۱۲۳۴۵۶۷۸۹') === '0123456789', '2. toLatinDigits converts Eastern Arabic-Indic digits');
    assert(toLatinDigits('2021-٠١-١٥') === '2021-01-15', '3. toLatinDigits handles mixed date text');

    const pastDate = helou(-3);
    const arabicDate = toArabicIndic(pastDate);

    const attPost = await http('POST', '/attendance', tokens.teacherA, {
      child_PersonID: ids.childA,
      AttendanceDate: arabicDate,
      Status: 'Present'
    });
    assert(attPost.status === 201 || attPost.status === 200, '4. attendance POST accepts Arabic-Indic date');

    const attRows = await db(
      'SELECT CAST(AttendanceDate AS CHAR) AS d FROM Attendances WHERE child_PersonID = ?',
      [ids.childA]
    );
    assert(attRows.length >= 1, '5. attendance record was stored');
    const storedAttDate = String(attRows[0].d).slice(0, 10);
    assert(storedAttDate === pastDate, '6. attendance date stored in Latin digits');

    const attGetArabic = await http(
      'GET',
      `/attendance?child_PersonID=${ids.childA}&date=${encodeURIComponent(arabicDate)}`,
      tokens.teacherA
    );
    assert(attGetArabic.status === 200, '7. attendance GET accepts Arabic-Indic date query');
    assert(
      Array.isArray(attGetArabic.data) && attGetArabic.data.length >= 1,
      '8. attendance GET with Arabic-Indic date finds the record'
    );

    const newUser = await http('POST', '/users', tokens.admin, {
      fullName: 'Digit Teacher',
      roleType: 'teacher',
      nationalId: toArabicIndic('55001'),
      phone: toArabicIndic('0591555001')
    });
    assert(newUser.status === 201, '9. user POST accepts Arabic-Indic nationalId/phone');
    const createdUser = newUser.data && newUser.data.user;
    assert(!!createdUser && !hasArabicIndic(createdUser.username), '10. created username uses Latin digits');
    assert(
      !!createdUser && createdUser.username === 'T55001@kg.alittihad',
      '11. username derived from Latin-normalized nationalId'
    );

    const childPost = await http('POST', '/children', tokens.admin, {
      F_name: 'Digit',
      L_name: 'Child',
      gender: 'Male',
      birth_date: toArabicIndic('2020-09-12'),
      num_of_brothers: toArabicIndic('2'),
      child_order: toArabicIndic('1')
    });
    assert(childPost.status === 201, '12. child POST accepts Arabic-Indic birth date/counts');
    const newChildId = childPost.data && (childPost.data.PersonID || childPost.data.id);
    assert(!!newChildId, '13. child was created');
    const childRows = await db('SELECT CAST(birth_date AS CHAR) AS bd, num_of_brothers FROM Children WHERE PersonID = ?', [newChildId]);
    assert(childRows.length === 1, '14. child row exists');
    const storedBirth = String(childRows[0].bd).slice(0, 10);
    assert(storedBirth === '2020-09-12', '15. birth_date stored in Latin digits');
    assert(Number(childRows[0].num_of_brothers) === 2, '16. num_of_brothers normalized to a number');

    const subjectCreate = await http('POST', '/subjects', tokens.admin, {
      Subject_name: 'Math',
      level: 'Level 1',
      semester: 'First'
    });
    assert(subjectCreate.status === 201, '17a. subject created for session test');
    const subjectRows = await db('SELECT SubjectID FROM Subjects LIMIT 1');
    const subjectId = subjectRows[0].SubjectID;

    const sessionDate = helou(1);
    const sessionPost = await http('POST', '/sessions', tokens.admin, {
      SubjectID: subjectId,
      section_id: ids.section1,
      teacher_PersonID: ids.teacherA.personId,
      Date: toArabicIndic(sessionDate),
      day: 'Sunday',
      Period: toArabicIndic('08:00') + ' - ' + toArabicIndic('08:45'),
      Duration: toArabicIndic('45')
    });
    assert(sessionPost.status === 201, '17. session POST accepts Arabic-Indic Date/Period/Duration');
    const sessionRowId = sessionPost.data && sessionPost.data.SessionID;
    assert(!!sessionRowId, '18. session was created');
    const sessionRows = await db('SELECT CAST(Date AS CHAR) AS d, Period, Duration FROM classSessions WHERE SessionID = ?', [sessionRowId]);
    assert(sessionRows.length === 1, '19. session row exists');
    const storedSessionDate = String(sessionRows[0].d).slice(0, 10);
    assert(storedSessionDate === sessionDate, '20. session date stored in Latin digits');
    assert(!hasArabicIndic(sessionRows[0].Period), '21. session Period stored without Arabic-Indic digits');
    assert(Number(sessionRows[0].Duration) === 45, '22. session Duration normalized to a number');

    const regPost = await http('POST', '/registration-requests', null, {
      childName: 'Digit Reg Child',
      fatherPhone: toArabicIndic('0591999001'),
      fatherNationalId: toArabicIndic('889900001')
    });
    assert(regPost.status === 201, '23. registration POST accepts Arabic-Indic phone/nationalId');
    const regRow = await db(
      'SELECT fatherPhone, fatherNationalId FROM RegistrationRequests WHERE id = ?',
      [regPost.data.id]
    );
    assert(
      regRow.length === 1 && !hasArabicIndic(regRow[0].fatherPhone) && !hasArabicIndic(regRow[0].fatherNationalId),
      '24. registration phone/nationalId stored in Latin digits'
    );

    const badNationalId = await http('POST', '/users', tokens.admin, {
      fullName: 'Invalid Id Teacher',
      roleType: 'teacher',
      nationalId: 'ABC',
      phone: '0591555002'
    });
    assert(badNationalId.status === 400, '25. non-numeric nationalId still rejected = 400');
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
