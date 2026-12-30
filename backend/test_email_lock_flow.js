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

    await db('UPDATE Users SET mustChangePassword = 0 WHERE id = ?', [1]);

    const teacherRow = await db('SELECT id, email, username, fullName FROM Users WHERE id = ?', [ids.teacherA.userId]);
    const parentRow = await db('SELECT id, email, username, fullName FROM Users WHERE id = ?', [ids.parentA.userId]);
    const secretaryRow = await db('SELECT id, email, username FROM Users WHERE id = ?', [ids.secretary]);
    assert(teacherRow[0] && parentRow[0] && secretaryRow[0], '1. seeded teacher/parent/secretary rows exist');

    const teacherEmailChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      email: 'teacher.locked@example.com'
    });
    assert(teacherEmailChange.status === 403, '2. teacher changing own email = 403');
    assert(teacherEmailChange.data?.code === 'email_change_forbidden', '3. teacher email change returns code email_change_forbidden');
    let check = await db('SELECT email FROM Users WHERE id = ?', [ids.teacherA.userId]);
    assert(check[0].email === teacherRow[0].email, '4. teacher email is unchanged in the database');

    const teacherUsernameChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      username: 'hacked.teacher'
    });
    assert(teacherUsernameChange.status === 403, '5. teacher changing own username = 403');
    assert(teacherUsernameChange.data?.code === 'email_change_forbidden', '6. teacher username change returns code email_change_forbidden');
    check = await db('SELECT username FROM Users WHERE id = ?', [ids.teacherA.userId]);
    assert(check[0].username === teacherRow[0].username, '7. teacher username is unchanged in the database');

    const teacherNameChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      fullName: 'Updated Teacher Name',
      phone: '0597999888',
      email: teacherRow[0].email
    });
    assert(teacherNameChange.status === 200, '8. teacher updating name/phone with unchanged email = 200 (email silently ignored)');
    check = await db('SELECT fullName, phone, email FROM Users WHERE id = ?', [ids.teacherA.userId]);
    assert(check[0].fullName === 'Updated Teacher Name' && check[0].phone === '0597999888', '9. teacher name and phone are saved');
    assert(check[0].email === teacherRow[0].email, '10. teacher email still unchanged after profile save');

    const parentEmailChange = await http('PUT', `/users/${ids.parentA.userId}`, tokens.parentA, {
      email: 'parent.locked@example.com'
    });
    assert(parentEmailChange.status === 403, '11. parent changing own email = 403');
    assert(parentEmailChange.data?.code === 'email_change_forbidden', '12. parent email change returns code email_change_forbidden');
    check = await db('SELECT email FROM Users WHERE id = ?', [ids.parentA.userId]);
    assert(check[0].email === parentRow[0].email, '13. parent email is unchanged in the database');

    const parentNameChange = await http('PUT', `/users/${ids.parentA.userId}`, tokens.parentA, {
      fullName: 'Updated Parent Name',
      email: parentRow[0].email
    });
    assert(parentNameChange.status === 200, '14. parent updating name with unchanged email = 200');
    check = await db('SELECT fullName FROM Users WHERE id = ?', [ids.parentA.userId]);
    assert(check[0].fullName === 'Updated Parent Name', '15. parent name is saved');
    check = await db('SELECT email FROM Users WHERE id = ?', [ids.parentA.userId]);
    assert(check[0].email === parentRow[0].email, '16. parent email still unchanged after profile save');

    const secretaryEmailChange = await http('PUT', `/users/${ids.secretary}`, tokens.secretary, {
      email: 'secretary.locked@example.com'
    });
    assert(secretaryEmailChange.status === 403, '17. secretary changing own email = 403 (secretary is not allowed to change email)');
    check = await db('SELECT email FROM Users WHERE id = ?', [ids.secretary]);
    assert(check[0].email === secretaryRow[0].email, '18. secretary email is unchanged in the database');

    const adminEmailChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.admin, {
      email: 'teacher.changed@example.com'
    });
    assert(adminEmailChange.status === 200, '19. admin changing another user email = 200');
    check = await db('SELECT email FROM Users WHERE id = ?', [ids.teacherA.userId]);
    assert(check[0].email === 'teacher.changed@example.com', '20. admin email change is stored');

    const duplicateEmail = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.admin, {
      email: parentRow[0].email
    });
    assert(duplicateEmail.status === 409, '21. admin changing email to an existing one = 409');
    assert(duplicateEmail.data?.code === 'duplicate_email', '22. duplicate email returns code duplicate_email');
    check = await db('SELECT email FROM Users WHERE id = ?', [ids.teacherA.userId]);
    assert(check[0].email === 'teacher.changed@example.com', '23. duplicate attempt leaves email unchanged');

    const duplicateUsername = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.admin, {
      username: 'admin'
    });
    assert(duplicateUsername.status === 409, '24. admin changing username to an existing one = 409');
    assert(duplicateUsername.data?.code === 'duplicate_email', '25. duplicate username returns code duplicate_email');

    const adminPhoneEdit = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.admin, {
      phone: '0597111222'
    });
    assert(adminPhoneEdit.status === 200, '26. admin normal phone edit without email still works');
    check = await db('SELECT phone, email FROM Users WHERE id = ?', [ids.teacherA.userId]);
    assert(check[0].phone === '0597111222' && check[0].email === 'teacher.changed@example.com', '27. admin edit saved phone and kept email');

    const adminOwnProfile = await http('PUT', '/users/1', tokens.admin, {
      fullName: 'Kg Admin Edited'
    });
    assert(adminOwnProfile.status === 200, '28. admin own profile update works');

    const teacherForbiddenField = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.parentA, {
      fullName: 'Cross Role Edit'
    });
    assert(teacherForbiddenField.status === 403, '29. parent updating another user is still 403');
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
