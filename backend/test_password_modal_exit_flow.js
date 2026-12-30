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
    const { http, db, tokens, ids, creds } = ctx;

    const adminCreate = await http('POST', '/users', tokens.admin, {
      fullName: 'Modal Teacher',
      roleType: 'teacher',
      phone: '0597000001',
      nationalId: '9000000001'
    });
    assert(
      adminCreate.status === 201 && !!adminCreate.data.tempPassword && adminCreate.data.user.mustChangePassword === true,
      '1. admin creates a user flagged mustChangePassword with a temp password'
    );

    const tempUsername = adminCreate.data.user.username;
    const tempPassword = adminCreate.data.tempPassword;
    const newUserId = adminCreate.data.user.id;

    const login = await http('POST', '/auth/login', null, {
      username: tempUsername,
      password: tempPassword
    });
    assert(
      login.status === 200 && login.data.user.mustChangePassword === true && !!login.data.token,
      '2. forced user logs in and receives a token with mustChangePassword = true'
    );
    const forcedToken = login.data.token;

    const meForced = await http('GET', '/auth/me', forcedToken);
    assert(meForced.status === 200, '3. /auth/me remains allowed while forced');

    const blockedBefore = await http('GET', '/children', forcedToken);
    assert(
      blockedBefore.status === 403 && blockedBefore.data.code === 'PASSWORD_CHANGE_REQUIRED',
      '4. protected routes stay restricted before the change (403 PASSWORD_CHANGE_REQUIRED)'
    );

    const cancelNoRequest = forcedToken;
    const meAfterCancel = await http('GET', '/auth/me', cancelNoRequest);
    assert(
      meAfterCancel.status === 200 && meAfterCancel.data.user.mustChangePassword === true,
      '5. cancelling without submitting keeps the session and the forced flag (token still valid)'
    );

    const change = await http('PUT', `/users/${newUserId}`, forcedToken, {
      currentPassword: tempPassword,
      newPassword: 'BrandNew@123'
    });
    assert(
      change.status === 200 && change.data.mustChangePassword === false,
      '6. completing the change clears mustChangePassword without requiring a new login'
    );

    const meAfterChange = await http('GET', '/auth/me', forcedToken);
    assert(
      meAfterChange.status === 200 && meAfterChange.data.user.mustChangePassword === false,
      '7. same token still authenticates right after the change (no forced logout)'
    );

    const nowAllowed = await http('GET', '/children', forcedToken);
    assert(
      nowAllowed.status === 200,
      '8. the previously restricted route is accessible with the same token after the change'
    );

    await db('UPDATE Users SET mustChangePassword = 1 WHERE id = ?', [newUserId]);

    const meReForced = await http('GET', '/auth/me', forcedToken);
    assert(
      meReForced.status === 200 && meReForced.data.user.mustChangePassword === true,
      '9. forced state can be re-entered (banner + reopen) while the session stays alive'
    );

    const reopenChange = await http('PUT', `/users/${newUserId}`, forcedToken, {
      currentPassword: 'BrandNew@123',
      newPassword: 'AnotherNew@123'
    });
    assert(
      reopenChange.status === 200 && reopenChange.data.mustChangePassword === false,
      '10. reopen after cancel completes the change successfully'
    );

    const optionalChange = await http('PUT', `/users/${ids.teacherA.userId}`, tokens.teacherA, {
      currentPassword: creds.teacherA.password,
      newPassword: 'TeacherA_New@123'
    });
    assert(
      optionalChange.status === 200 && optionalChange.data.mustChangePassword === false,
      '11. voluntary change from settings succeeds and keeps the user logged in'
    );

    const voluntaryMe = await http('GET', '/auth/me', tokens.teacherA);
    assert(
      voluntaryMe.status === 200 && voluntaryMe.data.user.mustChangePassword === false,
      '12. voluntary change does not force re-login (token still valid, flag false)'
    );

    const reloginVoluntary = await http('POST', '/auth/login', null, {
      username: creds.teacherA.username,
      password: 'TeacherA_New@123'
    });
    assert(reloginVoluntary.status === 200, '13. new password works on a fresh login');

    const oldPwLogin = await http('POST', '/auth/login', null, {
      username: creds.teacherA.username,
      password: creds.teacherA.password
    });
    assert(oldPwLogin.status === 401, '14. old password is rejected after the voluntary change');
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
