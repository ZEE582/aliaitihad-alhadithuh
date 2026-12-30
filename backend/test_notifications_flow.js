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

    async function countFor(userId) {
      const rows = await db(
        'SELECT COUNT(*) AS c FROM Notifications WHERE userId = ?',
        [userId]
      );
      return Number(rows[0].c);
    }

    async function latestFor(userId) {
      const rows = await db(
        'SELECT type, title, body, link, isRead FROM Notifications WHERE userId = ? ORDER BY id DESC LIMIT 1',
        [userId]
      );
      return rows[0] || null;
    }

    assert((await http('GET', '/notifications')).status === 401, '1. GET /notifications without token = 401');
    assert((await http('GET', '/notifications', tokens.parentA)).status === 200, '2. GET /notifications = 200');

    const emptyList = await http('GET', '/notifications', tokens.parentA);
    assert(
      emptyList.status === 200 && Array.isArray(emptyList.data.notifications) && emptyList.data.unreadCount === 0,
      '3. notifications list shape + unreadCount 0'
    );

    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Hebron',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());

    const attRes = await http('POST', '/attendance', tokens.admin, {
      childId: ids.childA,
      AttendanceDate: today,
      Status: 'Absent'
    });
    assert(attRes.status === 201 || attRes.status === 200, '4. admin records Absent attendance');
    const parentAbsentNote = await latestFor(ids.parentA.userId);
    assert(
      parentAbsentNote && parentAbsentNote.type === 'attendance_absent',
      '5. parentA notified on Absent attendance'
    );

    const attLate = await http('POST', '/attendance', tokens.admin, {
      childId: ids.childB,
      AttendanceDate: today,
      Status: 'Late'
    });
    assert(attLate.status === 201 || attLate.status === 200, '6. admin records Late attendance');
    const parentBLateNote = await latestFor(ids.parentB.userId);
    assert(
      parentBLateNote && parentBLateNote.type === 'attendance_late',
      '7. parentB notified on Late attendance'
    );

    const msgRes = await http('POST', '/messages', tokens.parentA, {
      childId: ids.childA,
      content: 'Test notification message'
    });
    assert(msgRes.status === 201, '8. parentA sends message to teacherA');
    const teacherMsgNote = await latestFor(ids.teacherA.userId);
    assert(
      teacherMsgNote && teacherMsgNote.type === 'message' && teacherMsgNote.link === 'messages',
      '9. teacherA notified on new message'
    );

    const noteRes = await http('POST', '/notes', tokens.teacherA, {
      childId: ids.childA,
      NoteText: 'Test notification note',
      NoteCategory: 'General'
    });
    assert(noteRes.status === 201, '10. teacherA creates note for childA');
    const parentNote = await latestFor(ids.parentA.userId);
    assert(
      parentNote && parentNote.type === 'note',
      '11. parentA notified on new note'
    );

    await db(
      'INSERT INTO Subjects (Subject_name, level, semester, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())',
      ['Notif Subject', 'Level 1', 'First']
    );
    const subjectRows = await db('SELECT SubjectID FROM Subjects ORDER BY SubjectID DESC LIMIT 1');
    const subjectId = subjectRows[0].SubjectID;

    const sessionRes = await http('POST', '/sessions', tokens.admin, {
      Date: today,
      day: 'Sunday',
      Period: '08:00 - 08:45',
      Duration: '45',
      SubjectID: subjectId,
      section_id: ids.section1,
      teacher_PersonID: ids.teacherA.personId
    });
    assert(sessionRes.status === 201, '12. admin creates session for teacherA section');
    const teacherSessionNote = await latestFor(ids.teacherA.userId);
    assert(
      teacherSessionNote && teacherSessionNote.type === 'session_added',
      '13. teacherA notified on new session'
    );

    const regRes = await http('POST', '/registration-requests', null, {
      childName: 'Notif Child'
    });
    assert(regRes.status === 201, '14. public creates registration request');
    const adminRegNote = await latestFor(ids.admin);
    assert(
      adminRegNote && adminRegNote.type === 'registration_request',
      '15. admin notified on new registration request'
    );
    const secretaryRegNote = await latestFor(ids.secretary);
    assert(
      secretaryRegNote && secretaryRegNote.type === 'registration_request',
      '16. secretary notified on new registration request'
    );

    const listRes = await http('GET', '/notifications', tokens.parentA);
    assert(
      listRes.status === 200 && listRes.data.unreadCount > 0,
      '17. parentA unreadCount reflects new notifications'
    );
    const firstId = listRes.data.notifications[0].id;

    const readRes = await http('PATCH', `/notifications/${firstId}/read`, tokens.parentA);
    assert(readRes.status === 200 && readRes.data.isRead === true, '18. mark single notification as read');

    const beforeAll = (await http('GET', '/notifications', tokens.parentA)).data.unreadCount;
    const readAllRes = await http('PATCH', '/notifications/read-all', tokens.parentA);
    assert(readAllRes.status === 200, '19. PATCH /notifications/read-all = 200');
    const afterAll = (await http('GET', '/notifications', tokens.parentA)).data.unreadCount;
    assert(beforeAll > 0 && afterAll === 0, '20. read-all clears unreadCount');

    const foreign = await db('SELECT id FROM Notifications WHERE userId != ? LIMIT 1', [ids.parentA.userId]);
    const foreignId = foreign[0].id;
    assert(
      (await http('PATCH', `/notifications/${foreignId}/read`, tokens.parentA)).status === 403,
      '21. marking another user notification = 403'
    );
    assert(
      (await http('DELETE', `/notifications/${foreignId}`, tokens.parentA)).status === 403,
      '22. deleting another user notification = 403'
    );
    assert(
      (await http('PATCH', '/notifications/999999/read', tokens.parentA)).status === 404,
      '23. marking missing notification = 404'
    );
    assert(
      (await http('DELETE', '/notifications/999999', tokens.parentA)).status === 404,
      '24. deleting missing notification = 404'
    );

    const deleteRes = await http('DELETE', `/notifications/${firstId}`, tokens.parentA);
    assert(deleteRes.status === 200, '25. delete own notification = 200');
    const afterDelete = await db('SELECT COUNT(*) AS c FROM Notifications WHERE id = ?', [firstId]);
    assert(Number(afterDelete[0].c) === 0, '26. deleted notification removed from DB');

    const limitRows = await db(
      'SELECT COUNT(*) AS c FROM Notifications WHERE userId = ?',
      [ids.parentA.userId]
    );
    assert(Number(limitRows[0].c) > 0 && Number(limitRows[0].c) <= 50, '27. parentA notifications persist within limit');

    const parentForbidden = await http('GET', '/notifications', tokens.parentA);
    assert(
      parentForbidden.status === 200 && !JSON.stringify(parentForbidden.data).includes('@'),
      '28. notifications payload carries no email'
    );

    const beforeB = await countFor(ids.parentB.userId);
    await http('POST', '/attendance', tokens.admin, {
      childId: ids.childC,
      AttendanceDate: today,
      Status: 'Absent'
    });
    const afterC = await countFor(ids.parentB.userId);
    assert(afterC === beforeB, '29. no notification when child has no linked parent');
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
