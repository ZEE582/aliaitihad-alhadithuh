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

    assert((await http('GET', '/messages/contacts')).status === 401, '1. GET /messages/contacts without token = 401');

    const teacherContacts = await http('GET', '/messages/contacts', tokens.teacherA);
    assert(teacherContacts.status === 200 && Array.isArray(teacherContacts.data), '2. teacher GET contacts = 200 array');
    const teacherContactRoles = teacherContacts.data.map((c) => c.roleType).sort();
    assert(
      teacherContacts.data.length === 2 &&
        teacherContactRoles.join(',') === 'admin,secretary',
      '3. teacher sees exactly admin + secretary'
    );
    assert(
      !teacherContacts.data.some((c) => c.id === ids.teacherA.userId),
      '4. contacts exclude self'
    );

    const adminContacts = await http('GET', '/messages/contacts', tokens.admin);
    assert(
      adminContacts.status === 200 &&
        adminContacts.data.every((c) => c.roleType === 'teacher') &&
        adminContacts.data.length === 2,
      '5. admin sees exactly 2 teachers'
    );

    const secretaryContacts = await http('GET', '/messages/contacts', tokens.secretary);
    assert(
      secretaryContacts.status === 200 && secretaryContacts.data.every((c) => c.roleType === 'teacher'),
      '6. secretary sees teachers'
    );

    const parentContacts = await http('GET', '/messages/contacts', tokens.parentA);
    assert(
      parentContacts.status === 200 && Array.isArray(parentContacts.data) && parentContacts.data.length === 0,
      '7. parent GET contacts = empty array'
    );

    const teacherToAdmin = await http('POST', '/messages', tokens.teacherA, {
      receiverId: ids.admin,
      content: 'Teacher to admin message'
    });
    assert(teacherToAdmin.status === 201, '8. teacher -> admin message = 201');

    const teacherToSecretary = await http('POST', '/messages', tokens.teacherA, {
      receiverId: ids.secretary,
      content: 'Teacher to secretary message'
    });
    assert(teacherToSecretary.status === 201, '9. teacher -> secretary message = 201');

    const adminToTeacher = await http('POST', '/messages', tokens.admin, {
      receiverId: ids.teacherA.userId,
      content: 'Admin to teacher message'
    });
    assert(adminToTeacher.status === 201, '10. admin -> teacher message = 201');

    const teacherToTeacher = await http('POST', '/messages', tokens.teacherA, {
      receiverId: ids.teacherB.userId,
      content: 'Teacher to teacher'
    });
    assert(teacherToTeacher.status === 403, '11. teacher -> teacher = 403');

    const parentToParent = await http('POST', '/messages', tokens.parentA, {
      receiverId: ids.parentB.userId,
      content: 'Parent to parent'
    });
    assert(parentToParent.status === 403, '12. parent -> parent = 403');

    const parentToTeacher = await http('POST', '/messages', tokens.parentA, {
      childId: ids.childA,
      content: 'Parent to own child teacher'
    });
    assert(parentToTeacher.status === 201, '13. parent -> own child teacher = 201');

    const teacherToParent = await http('POST', '/messages', tokens.teacherA, {
      childId: ids.childA,
      content: 'Teacher to own student parent'
    });
    assert(teacherToParent.status === 201, '14. teacher -> own student parent = 201');

    const adminThreads = await http('GET', '/messages', tokens.admin);
    assert(adminThreads.status === 200, '15. admin GET /messages = 200');
    const adminThreadMessages = adminThreads.data.filter((m) => m.subject === 'admin-message');
    assert(adminThreadMessages.length >= 2, '16. admin sees admin-thread messages tagged by subject');

    const emailLeak = JSON.stringify(adminThreads.data).includes('@');
    assert(!emailLeak, '17. messages payload carries no email');

    const teacherToParentOtherChild = await http('POST', '/messages', tokens.teacherB, {
      childId: ids.childA,
      content: 'TeacherB (wrong section) to childA parent'
    });
    assert(teacherToParentOtherChild.status === 403, '18. teacher -> parent of child outside section = 403');

    const dbCount = await db(
      "SELECT COUNT(*) AS c FROM Messages WHERE subject = 'admin-message'"
    );
    assert(Number(dbCount[0].c) >= 3, '19. admin-thread messages persisted with admin-message subject in DB');

    const storedAdminMsg = await db(
      "SELECT receiverId, content FROM Messages WHERE subject = 'admin-message' AND content = 'Teacher to admin message' LIMIT 1"
    );
    assert(
      storedAdminMsg.length === 1 && storedAdminMsg[0].receiverId === ids.admin,
      '20. teacher->admin message stored with correct receiver'
    );

    const notifRows = await db(
      "SELECT COUNT(*) AS c FROM Notifications WHERE userId = ? AND type = 'message'",
      [ids.admin]
    );
    assert(Number(notifRows[0].c) >= 1, '21. admin notified on incoming admin message');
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
