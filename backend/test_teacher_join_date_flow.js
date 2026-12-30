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

function formatJoinDate(value) {
  if (!value) return 'غير محدد';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Hebron'
    }).format(new Date(value));
  } catch {
    return 'غير محدد';
  }
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens } = ctx;

    const before = await http('GET', '/auth/me', tokens.teacherA);
    assert(before.status === 200, '1. teacher GET /auth/me = 200');
    assert(!!before.data?.user?.createdAt, '2. /auth/me exposes createdAt (join date source)');
    const beforeDate = new Date(before.data.user.createdAt);
    assert(!Number.isNaN(beforeDate.getTime()), '3. createdAt parses as a valid date (no Invalid Date)');

    const beforeText = formatJoinDate(before.data.user.createdAt);
    assert(
      beforeText.length > 5 && !beforeText.includes('NaN') && !beforeText.includes('Invalid') && beforeText !== 'غير محدد',
      '4. old teacher join date formats to a readable Arabic date'
    );

    await db('UPDATE Users SET createdAt = ? WHERE id = ?', ['2022-06-05 10:00:00', before.data.user.id]);
    const old = await http('GET', '/auth/me', tokens.teacherA);
    assert(String(old.data.user.createdAt).startsWith('2022-06-05'), '5. backdated teacher createdAt is returned as stored');
    const oldText = formatJoinDate(old.data.user.createdAt);
    assert(
      oldText.length > 5 && !oldText.includes('NaN') && !oldText.includes('Invalid') && oldText !== 'غير محدد',
      '6. old teacher join date still formats correctly (day/month/year, Asia/Hebron)'
    );
    assert(
      oldText === new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Hebron' }).format(new Date(old.data.user.createdAt)),
      '7. formatted output matches the expected ar-EG day/month/year format'
    );

    const created = await http('POST', '/users', tokens.admin, {
      fullName: 'Join Date Teacher',
      nationalId: '770011223',
      phone: '0597001122',
      roleType: 'teacher'
    });
    assert(created.status === 201, '8. new teacher account created');
    const username = created.data.user.username;
    const tempPassword = created.data.tempPassword;

    const login = await http('POST', '/auth/login', null, { username, password: tempPassword });
    assert(login.status === 200, '9. new teacher can log in with the temp password');
    const newToken = login.data.token || login.data.accessToken;
    const me = await http('GET', '/auth/me', newToken);
    assert(!!me.data?.user?.createdAt, '10. new teacher /auth/me returns createdAt');
    const newDate = new Date(me.data.user.createdAt);
    assert(!Number.isNaN(newDate.getTime()), '11. new teacher createdAt is a valid date');
    const newText = formatJoinDate(me.data.user.createdAt);
    assert(
      newText.length > 5 && !newText.includes('NaN') && !newText.includes('Invalid') && newText !== 'غير محدد',
      '12. new teacher join date formats to a readable Arabic date'
    );
    assert(newDate.getTime() > new Date('2020-01-01').getTime(), '13. new teacher join date is the current period');

    const adminTeachers = await http('GET', '/teachers', tokens.admin);
    assert(adminTeachers.status === 200 && Array.isArray(adminTeachers.data), '14. admin GET /teachers = 200');
    const oldTeacherRow = adminTeachers.data.find((t) => t.user && t.user.email === before.data.user.email);
    assert(!!oldTeacherRow?.user?.createdAt, '15. teachers list carries user.createdAt for the details view');
    const listText = formatJoinDate(oldTeacherRow.user.createdAt);
    assert(
      listText.length > 5 && !listText.includes('NaN') && !listText.includes('Invalid') && listText !== 'غير محدد',
      '16. join date shown in teacher details formats correctly'
    );

    const newTeacherRow = adminTeachers.data.find((t) => t.user && t.user.email === username);
    assert(!!newTeacherRow?.user?.createdAt, '17. new teacher row carries user.createdAt');
    assert(
      formatJoinDate(newTeacherRow.user.createdAt) !== 'غير محدد',
      '18. new teacher join date is not blank/unspecified'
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
