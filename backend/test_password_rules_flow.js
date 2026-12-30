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

function isStrong(password) {
  return typeof password === 'string' && password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens, ids, creds } = ctx;

    const shortChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      currentPassword: 'TeacherA1',
      newPassword: 'Ab1'
    });
    assert(shortChange.status === 400, '1. self-change shorter than 8 = 400');

    const noDigit = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      currentPassword: 'TeacherA1',
      newPassword: 'abcdefghij'
    });
    assert(noDigit.status === 400, '2. self-change without a digit = 400');
    assert(noDigit.data?.code === 'password_requirements', '3. missing digit returns code password_requirements');

    const noLetter = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      currentPassword: 'TeacherA1',
      newPassword: '1234567890'
    });
    assert(noLetter.status === 400, '4. self-change without a letter = 400');
    assert(noLetter.data?.code === 'password_requirements', '5. missing letter returns code password_requirements');

    const sameAsCurrent = await http('PUT', `/users/${ids.teacherB.userId}`, tokens.teacherB, {
      currentPassword: 'TeacherB1',
      newPassword: 'TeacherB1'
    });
    assert(sameAsCurrent.status === 400, '6. self-change equal to current = 400');

    const validChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      currentPassword: 'TeacherA1',
      newPassword: 'NewSecure99'
    });
    assert(validChange.status === 200, '7. valid self-change (8+, letter, digit, different) = 200');

    const reloginOld = await http('POST', '/auth/login', null, {
      username: creds.teacherA.username,
      password: 'TeacherA1'
    });
    assert(reloginOld.status === 401, '8. old password no longer works after the change');

    const reloginNew = await http('POST', '/auth/login', null, {
      username: creds.teacherA.username,
      password: 'NewSecure99'
    });
    assert(reloginNew.status === 200, '9. new password works for login');

    const reset = await http('POST', `/users/${ids.teacherB.userId}/reset-password`, tokens.admin, {});
    assert(reset.status === 200, '10. admin reset-password still works');
    assert(isStrong(reset.data?.tempPassword), '11. generated temp password itself satisfies letter+digit+8');

    const loginTemp = await http('POST', '/auth/login', null, {
      username: creds.teacherB.username,
      password: reset.data.tempPassword
    });
    assert(loginTemp.status === 200, '12. generated temp password can log in');

    const adminManualWeak = await http('PUT', `/users/${ids.teacherB.userId}`, tokens.admin, {
      password: 'onlyletters'
    });
    assert(adminManualWeak.status === 400, '13. admin manual weak password = 400');
    assert(adminManualWeak.data?.code === 'password_requirements', '14. manual weak password returns code password_requirements');

    const adminManualStrong = await http('PUT', `/users/${ids.teacherB.userId}`, tokens.admin, {
      password: 'ManualPass1'
    });
    assert(adminManualStrong.status === 200, '15. admin manual strong password = 200');

    const teacherResetSelf = await http('POST', `/users/${ids.parentA.userId}/reset-password`, tokens.teacherA, {});
    assert(teacherResetSelf.status === 403, '16. teacher cannot reset another user password');

    const rows = await db('SELECT password FROM Users WHERE id = ?', [ids.teacherA.userId]);
    const passwordService = require('./services/PasswordService');
    assert(await passwordService.compare('NewSecure99', rows[0].password), '17. new password is stored hashed');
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
