const harness = require('./test_helpers/harness');

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${label}`);
  } else {
    failed += 1;
    console.log(`FAIL ${label}`);
  }
}

async function main() {
  const ctx = await harness.init();
  const { http, db, tokens, ids } = ctx;

  try {
    const subjectA = await db(
      'INSERT INTO Subjects (Subject_name, level, semester, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())',
      ['Math', 'Level 1', 'S1']
    );
    const subjectAId = subjectA.insertId;

    const subjectB = await db(
      'INSERT INTO Subjects (Subject_name, level, semester, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())',
      ['Arabic', 'Level 1', 'S1']
    );
    const subjectBId = subjectB.insertId;

    const session1 = await db(
      `INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, Duration, teacher_PersonID, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      ['2026-01-04', 'sunday', '08:00 - 09:00', subjectAId, ids.section1, '60', ids.teacherA.personId]
    );
    const session2 = await db(
      `INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, Duration, teacher_PersonID, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      ['2026-01-04', 'sunday', '09:00 - 09:30', subjectBId, ids.section1, '30', ids.teacherA.personId]
    );
    const session3 = await db(
      `INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, Duration, teacher_PersonID, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      ['2026-01-05', 'monday', '10:00 - 11:30', subjectAId, ids.section1, '90', ids.teacherA.personId]
    );
    const badSession = await db(
      `INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, Duration, teacher_PersonID, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      ['2026-01-06', 'tuesday', 'BROKEN', subjectAId, ids.section1, '45', ids.teacherA.personId]
    );
    await db(
      `INSERT INTO classSessions (Date, day, Period, SubjectID, section_id, Duration, teacher_PersonID, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      ['2026-01-07', 'wednesday', '11:00 - 12:00', subjectAId, ids.section2, '60', ids.teacherB.personId]
    );

    assert(session1.insertId > 0 && session2.insertId > 0 && session3.insertId > 0, '1. sessions inserted');

    const noToken = await http('GET', `/teachers/${ids.teacherA.personId}/schedule`);
    assert(noToken.status === 401, '2. schedule without token = 401');

    const parentRes = await http('GET', `/teachers/${ids.teacherA.personId}/schedule`, tokens.parentA);
    assert(parentRes.status === 403, '3. parent schedule = 403');

    const adminRes = await http('GET', `/teachers/${ids.teacherA.personId}/schedule`, tokens.admin);
    assert(adminRes.status === 200, '4. admin schedule = 200');
    assert(typeof adminRes.data.teacherId === 'number', '5. payload has teacherId');
    assert(adminRes.data.workHours && adminRes.data.workHours.start === '08:00' && adminRes.data.workHours.end === '12:00', '6. default work hours 08:00-12:00');
    assert(Array.isArray(adminRes.data.days) && adminRes.data.days.length === 7, '7. days array length 7');

    const sunday = adminRes.data.days.find((d) => d.day === 'sunday');
    const monday = adminRes.data.days.find((d) => d.day === 'monday');
    const tuesday = adminRes.data.days.find((d) => d.day === 'tuesday');

    assert(sunday && sunday.sessions.length === 2, '8. sunday has 2 sessions');
    assert(monday && monday.sessions.length === 1, '9. monday has 1 session');
    assert(tuesday && tuesday.sessions.length === 0, '10. invalid-period session ignored for tuesday');

    assert(sunday.sessions[0].startMinutes === 480 && sunday.sessions[1].startMinutes === 540, '11. sunday sessions sorted by start time');
    assert(sunday.sessions[0].durationMinutes === 60 && sunday.sessions[1].durationMinutes === 30, '12. durations parsed');
    assert(sunday.sessions[0].subjectName === 'Math' && sunday.sessions[1].subjectName === 'Arabic', '13. subject names included');
    assert(sunday.sessions[0].sectionName === 'Sunshine', '14. section name included');
    assert(Array.isArray(adminRes.data.ignored) && adminRes.data.ignored.length === 1, '15. one ignored session reported');
    assert(adminRes.data.ignored[0].SessionID === badSession.insertId, '16. ignored session id correct');

    const teacherSelf = await http('GET', `/teachers/${ids.teacherA.personId}/schedule`, tokens.teacherA);
    assert(teacherSelf.status === 200, '17. teacher can view own schedule');

    const teacherOther = await http('GET', `/teachers/${ids.teacherA.personId}/schedule`, tokens.teacherB);
    assert(teacherOther.status === 403, '18. teacher cannot view other teacher schedule');

    const secretaryRes = await http('GET', `/teachers/${ids.teacherB.personId}/schedule`, tokens.secretary);
    assert(secretaryRes.status === 200, '19. secretary can view any teacher schedule');
    const wednesday = secretaryRes.data.days.find((d) => d.day === 'wednesday');
    assert(wednesday && wednesday.sessions.length === 1 && wednesday.sessions[0].subjectName === 'Math', '20. teacherB wednesday session present');

    const missing = await http('GET', '/teachers/999999/schedule', tokens.admin);
    assert(missing.status === 404, '21. missing teacher = 404');

    const payloadStr = JSON.stringify(adminRes.data);
    assert(!payloadStr.includes('@'), '22. schedule payload carries no email');
  } catch (err) {
    failed += 1;
    console.log(`FAIL unexpected error: ${err && err.message ? err.message : err}`);
    console.log(err && err.stack ? err.stack : '');
  } finally {
    try {
      await ctx.stop();
    } catch (e) {}
  }

  console.log(`\nSummary: ${passed} Passed, ${failed} Failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
