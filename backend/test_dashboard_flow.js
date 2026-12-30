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

    async function count(sql, params) {
      const rows = await db(sql, params);
      return Number(rows[0].c);
    }

    assert((await http('GET', '/dashboard/stats')).status === 401, '1. GET /dashboard/stats without token = 401');
    assert((await http('GET', '/dashboard/activity')).status === 401, '2. GET /dashboard/activity without token = 401');

    assert((await http('GET', '/dashboard/stats', tokens.teacherA)).status === 403, '3. teacher GET /dashboard/stats = 403');
    assert((await http('GET', '/dashboard/activity', tokens.teacherA)).status === 403, '4. teacher GET /dashboard/activity = 403');
    assert((await http('GET', '/dashboard/stats', tokens.parentA)).status === 403, '5. parent GET /dashboard/stats = 403');
    assert((await http('GET', '/dashboard/activity', tokens.parentA)).status === 403, '6. parent GET /dashboard/activity = 403');

    const adminRes = await http('GET', '/dashboard/stats', tokens.admin);
    assert(adminRes.status === 200 && adminRes.data && adminRes.data.children, '7. admin GET /dashboard/stats = 200');
    const secretaryRes = await http('GET', '/dashboard/stats', tokens.secretary);
    assert(secretaryRes.status === 200, '8. secretary GET /dashboard/stats = 200');

    const stats = adminRes.data;

    const dbChildren = await count('SELECT COUNT(*) AS c FROM Children');
    const dbWithoutSection = await count('SELECT COUNT(*) AS c FROM Children WHERE section_id IS NULL');
    const dbTeachers = await count('SELECT COUNT(*) AS c FROM Teachers');
    const dbPending = await count("SELECT COUNT(*) AS c FROM RegistrationRequests WHERE status = 'pending'");
    const dbAttendance = await count('SELECT COUNT(*) AS c FROM Attendances WHERE DATE(AttendanceDate) = ?', [stats.today]);
    const dbNotes = await count('SELECT COUNT(*) AS c FROM Notes');
    const dbMessages = await count('SELECT COUNT(*) AS c FROM Messages');

    assert(stats.children.total === dbChildren, '9. children.total matches DB count');
    assert(stats.children.withoutSection === dbWithoutSection, '10. children.withoutSection matches DB count');
    assert(stats.teachers.total === dbTeachers, '11. teachers.total matches DB count');
    assert(stats.registrationRequests.pending === dbPending, '12. registrationRequests.pending matches DB count');
    assert(stats.attendanceToday.total === dbAttendance, '13. attendanceToday.total matches DB (today)');
    assert(stats.notes.total === dbNotes, '14. notes.total matches DB count');
    assert(stats.messages.total === dbMessages, '15. messages.total matches DB count');
    assert(stats.attendanceLast7Days.length === 7, '16. attendanceLast7Days has 7 entries');
    assert(
      stats.attendanceToday.present + stats.attendanceToday.absent + stats.attendanceToday.late + stats.attendanceToday.excused === stats.attendanceToday.total,
      '17. attendanceToday statuses sum to total'
    );

    const activityRes = await http('GET', '/dashboard/activity', tokens.admin);
    assert(activityRes.status === 200 && Array.isArray(activityRes.data), '18. admin GET /dashboard/activity = 200 array');
    const activity = activityRes.data;
    let sorted = true;
    for (let i = 1; i < activity.length; i += 1) {
      if (new Date(activity[i - 1].time) < new Date(activity[i].time)) sorted = false;
    }
    assert(sorted, '19. activity sorted newest-first');
    const shapeOk = activity.every((event) => {
      const keys = Object.keys(event).sort().join(',');
      return keys === 'actor,text,time,type';
    });
    assert(shapeOk, '20. activity events expose only type,text,time,actor');
    const raw = JSON.stringify(activity);
    assert(
      !/@|fatherNationalId|NoteText|content|fatherPhone|motherPhone/i.test(raw),
      '21. activity contains no sensitive fields/values'
    );

    const createChild = await http('POST', '/children', tokens.admin, {
      Name: 'Dashboard Child',
      F_name: 'Dashboard',
      L_name: 'Child',
      gender: 'Male',
      birth_date: '2021-01-01'
    });
    assert(createChild.status === 201, '22. admin can add a child');
    const afterChild = await http('GET', '/dashboard/stats', tokens.admin);
    assert(afterChild.data.children.total === stats.children.total + 1, '23. new child appears in children.total immediately');

    const createRequest = await http('POST', '/registration-requests', null, {
      childName: 'Dashboard Request Child',
      fatherName: 'Dashboard Father',
      fatherNationalId: '1234567890',
      fatherPhone: '0590000009',
      twins: [],
      gender: 'ذكر',
      birthDate: '2021-02-02'
    });
    assert(createRequest.status === 201, '24. public registration request created');
    const afterRequest = await http('GET', '/dashboard/stats', tokens.admin);
    assert(
      afterRequest.data.registrationRequests.pending === stats.registrationRequests.pending + 1,
      '25. new request appears in registrationRequests.pending immediately'
    );

    const createAttendance = await http('POST', '/attendance', tokens.admin, {
      child_PersonID: ids.childA,
      AttendanceDate: stats.today,
      Status: 'Present'
    });
    assert(createAttendance.status === 201 || createAttendance.status === 200, '26. admin can record attendance');
    const afterAttendance = await http('GET', '/dashboard/stats', tokens.admin);
    assert(
      afterAttendance.data.attendanceToday.total === stats.attendanceToday.total + 1,
      '27. new attendance appears in attendanceToday.total immediately'
    );

    const activityAfter = await http('GET', '/dashboard/activity', tokens.admin);
    const types = activityAfter.data.map((event) => event.type);
    assert(types.includes('child_added'), '28. activity shows new child');
    assert(types.includes('registration_request'), '29. activity shows new registration request');
    assert(types.includes('attendance_recorded'), '30. activity shows recorded attendance');

    await db('SET FOREIGN_KEY_CHECKS = 0');
    const tables = [
      'TeacherAttendances',
      'Attendances',
      'Notes',
      'Messages',
      'Reports',
      'ClassRoom_ClassSessions',
      'classSessions',
      'Child_Guardians',
      'Children',
      'Sections',
      'ClassRooms',
      'RegistrationRequests'
    ];
    for (const table of tables) {
      await db(`DELETE FROM \`${table}\``);
    }
    await db('SET FOREIGN_KEY_CHECKS = 1');

    const emptyRes = await http('GET', '/dashboard/stats', tokens.admin);
    assert(emptyRes.status === 200, '31. stats on empty data = 200');
    const empty = emptyRes.data;
    assert(empty.children.total === 0 && empty.children.withoutSection === 0, '32. empty DB children counts = 0');
    assert(empty.children.byClass.length === 0 && empty.children.bySection.length === 0, '33. empty DB distributions = []');
    assert(empty.registrationRequests.pending === 0, '34. empty DB pending requests = 0');
    assert(empty.attendanceToday.total === 0 && empty.attendanceToday.rate === 0, '35. empty DB attendance = 0');
    assert(empty.notes.total === 0 && empty.messages.total === 0, '36. empty DB notes/messages = 0');

    const emptyActivity = await http('GET', '/dashboard/activity', tokens.admin);
    assert(
      emptyActivity.status === 200 && Array.isArray(emptyActivity.data) && emptyActivity.data.length === 0,
      '37. empty DB activity = [] with 200'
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
