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
    const { http, db, tokens, ids, models } = ctx;

    const subject = await models.Subject.create({
      Subject_name: 'Arabic',
      level: 'L1',
      semester: 'S1'
    });

    const teacherA = ids.teacherA.personId;
    const section1 = ids.section1;
    const section2 = ids.section2;

    const defaultHours = await http('GET', '/settings/work-hours', tokens.admin);
    assert(
      defaultHours.status === 200 &&
        defaultHours.data?.start === '08:00' &&
        defaultHours.data?.end === '12:00',
      '1. GET /settings/work-hours returns default 08:00-12:00'
    );

    const teacherHours = await http('PUT', '/settings/work-hours', tokens.teacherA, {
      start: '07:00',
      end: '13:00'
    });
    assert(teacherHours.status === 403, '2. teacher cannot edit work hours = 403');

    const secHours = await http('PUT', '/settings/work-hours', tokens.secretary, {
      start: '07:00',
      end: '13:00'
    });
    assert(secHours.status === 403, '3. secretary cannot edit work hours = 403');

    const badFormat = await http('PUT', '/settings/work-hours', tokens.admin, {
      start: '8:00',
      end: '13:00'
    });
    assert(badFormat.status === 400 && badFormat.data?.code === 'invalid_work_hours', '4. malformed work hours = 400 invalid_work_hours');

    const badOrder = await http('PUT', '/settings/work-hours', tokens.admin, {
      start: '12:00',
      end: '08:00'
    });
    assert(badOrder.status === 400 && badOrder.data?.code === 'invalid_work_hours', '5. work hours end before start = 400 invalid_work_hours');

    const setHours = await http('PUT', '/settings/work-hours', tokens.admin, {
      start: '08:00',
      end: '12:00'
    });
    assert(setHours.status === 200, '6. admin saves work hours = 200');
    const readBack = await http('GET', '/settings/work-hours', tokens.admin);
    assert(readBack.data?.start === '08:00' && readBack.data?.end === '12:00', '7. saved work hours are persisted');

    const valid = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '09:00 - 09:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1,
      teacher_PersonID: teacherA
    });
    assert(valid.status === 201, '8. valid in-hours session = 201');

    const early = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '07:00 - 07:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(early.status === 400 && early.data?.code === 'outside_work_hours', '9. session before work hours = 400 outside_work_hours');

    const late = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '11:30 - 12:15',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(late.status === 400 && late.data?.code === 'outside_work_hours', '10. session ending after work hours = 400 outside_work_hours');

    const badDuration = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '10:00 - 10:50',
      Duration: '50',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(badDuration.status === 400 && badDuration.data?.code === 'invalid_duration', '11. unsupported duration (50) = 400 invalid_duration');

    const missingDuration = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '10:00 - 10:45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(missingDuration.status === 400 && missingDuration.data?.code === 'invalid_duration', '12. missing duration = 400 invalid_duration');

    const mismatch = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '10:00 - 10:45',
      Duration: '60',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(mismatch.status === 400 && mismatch.data?.code === 'duration_period_mismatch', '13. period length not matching duration = 400 duration_period_mismatch');

    const badPeriod = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '9:00-9:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(badPeriod.status === 400 && badPeriod.data?.code === 'invalid_period', '14. malformed period string = 400 invalid_period');

    const overlapSection = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '09:15 - 10:00',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(overlapSection.status === 409 && overlapSection.data?.code === 'session_conflict', '15. overlapping same section same date = 409 session_conflict');

    const overlapTeacher = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '09:00 - 09:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section2,
      teacher_PersonID: teacherA
    });
    assert(overlapTeacher.status === 409 && overlapTeacher.data?.code === 'session_conflict', '16. overlapping same teacher other section = 409 session_conflict');

    const adjacent = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-01',
      day: 'Sunday',
      Period: '09:45 - 10:30',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(adjacent.status === 201, '17. adjacent (non-overlapping) session same section = 201');

    const teacherPost = await http('POST', '/sessions', tokens.teacherA, {
      Date: '2026-11-02',
      day: 'Monday',
      Period: '09:00 - 09:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(teacherPost.status === 403, '18. teacher cannot create sessions = 403');

    const secretaryPost = await http('POST', '/sessions', tokens.secretary, {
      Date: '2026-11-02',
      day: 'Monday',
      Period: '09:00 - 09:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(secretaryPost.status === 403, '19. secretary cannot create sessions = 403');

    const extendHours = await http('PUT', '/settings/work-hours', tokens.admin, {
      start: '08:00',
      end: '14:00'
    });
    assert(extendHours.status === 200, '20. admin extends work hours to 14:00 = 200');

    const afterExtend = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-02',
      day: 'Monday',
      Period: '12:30 - 13:15',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(afterExtend.status === 201, '21. session after extended hours = 201 (work hours take effect)');

    const shrinkBack = await http('PUT', '/settings/work-hours', tokens.admin, {
      start: '08:00',
      end: '12:00'
    });
    assert(shrinkBack.status === 200, '22. admin restores work hours to 12:00 = 200');

    const editTarget = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-03',
      day: 'Tuesday',
      Period: '09:00 - 09:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(editTarget.status === 201, '23. target session for edit = 201');

    const editConflict = await http('PUT', `/sessions/${editTarget.data.SessionID}`, tokens.admin, {
      Period: '07:15 - 08:00',
      Duration: '45'
    });
    assert(editConflict.status === 400 && editConflict.data?.code === 'outside_work_hours', '24. editing a session outside work hours = 400 outside_work_hours');

    const editValid = await http('PUT', `/sessions/${editTarget.data.SessionID}`, tokens.admin, {
      Period: '10:00 - 11:00',
      Duration: '60'
    });
    assert(editValid.status === 200, '25. editing a session to a valid slot = 200');

    const blocker = await http('POST', '/sessions', tokens.admin, {
      Date: '2026-11-03',
      day: 'Tuesday',
      Period: '09:00 - 09:45',
      Duration: '45',
      SubjectID: subject.SubjectID,
      section_id: section1
    });
    assert(blocker.status === 201, '26. blocker session for overlap edit = 201');

    const editOverlap = await http('PUT', `/sessions/${editTarget.data.SessionID}`, tokens.admin, {
      Period: '09:30 - 10:15',
      Duration: '45'
    });
    assert(editOverlap.status === 409 && editOverlap.data?.code === 'session_conflict', '27. editing into an overlapping slot = 409 session_conflict');

    const teacherPut = await http('PUT', `/sessions/${editTarget.data.SessionID}`, tokens.teacherA, {
      Period: '08:00 - 08:45',
      Duration: '45'
    });
    assert(teacherPut.status === 403, '28. teacher cannot edit sessions = 403');

    const sessionRows = await db('SELECT COUNT(*) AS cnt FROM classSessions');
    assert(Number(sessionRows[0].cnt) === 5, '29. exactly the five accepted sessions exist');

    const hoursRow = await db('SELECT `key`, `value` FROM Settings WHERE `key` = ?', ['work_hours']);
    const hoursValue = hoursRow.length === 1
      ? (typeof hoursRow[0].value === 'string' ? JSON.parse(hoursRow[0].value) : hoursRow[0].value)
      : null;
    assert(
      hoursValue && hoursValue.start === '08:00' && hoursValue.end === '12:00',
      '30. work hours stored in Settings table'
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
    console.log(`Summary: ${passed} Passed, ${failed} Failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
