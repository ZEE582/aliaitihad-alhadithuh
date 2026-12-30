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

    assert(
      (await http('GET', `/classes/${ids.classRoom}/children`)).status === 401,
      '1. GET /classes/:id/children without token = 401'
    );

    assert(
      (await http('GET', `/classes/${ids.classRoom}/children`, tokens.parentA)).status === 403,
      '2. parent GET class children = 403'
    );

    const adminRes = await http('GET', `/classes/${ids.classRoom}/children`, tokens.admin);
    assert(
      adminRes.status === 200 && Array.isArray(adminRes.data),
      '3. admin GET class children = 200 array'
    );

    const adminTotal = adminRes.data.reduce((t, g) => t + g.children.length, 0);
    const dbClassChildren = await db(
      'SELECT COUNT(*) AS c FROM Children WHERE classID = ?',
      [ids.classRoom]
    );
    assert(
      adminTotal === Number(dbClassChildren[0].c),
      '4. admin sees all class children grouped'
    );

    const sectionIds = adminRes.data.map((g) => g.sectionId).sort();
    assert(
      adminRes.data.every((g) => g.sectionId !== null) && adminRes.data.length === 2,
      '5. admin result grouped by the two sections'
    );

    let sortedOk = true;
    for (const group of adminRes.data) {
      const names = group.children.map((c) => c.name);
      const sorted = [...names].sort((a, b) => a.localeCompare(b, 'ar'));
      if (JSON.stringify(names) !== JSON.stringify(sorted)) sortedOk = false;
    }
    assert(sortedOk, '6. children sorted by name within group');

    assert(
      adminRes.data.every((g) => g.children.every((c) => c.name && c.name.length > 0)),
      '6b. child names present'
    );

    assert(
      adminRes.data.every((g) => g.children.every((c) => typeof c.age === 'number' || c.age === null)),
      '7. age computed for each child'
    );

    assert(
      adminRes.data.every((g) => typeof g.sectionName === 'string' && g.sectionName.length > 0),
      '8. section name included in each group'
    );

    const teacherRes = await http('GET', `/classes/${ids.classRoom}/children`, tokens.teacherA);
    assert(teacherRes.status === 200, '9. teacher GET class children = 200');
    const teacherTotal = teacherRes.data.reduce((t, g) => t + g.children.length, 0);
    assert(teacherTotal === 1, '10. teacher sees only own section children (1)');
    assert(
      teacherRes.data[0] && teacherRes.data[0].sectionId === ids.section1,
      '11. teacher result limited to own section'
    );

    const teacherBRes = await http('GET', `/classes/${ids.classRoom}/children`, tokens.teacherB);
    const teacherBTotal = teacherBRes.data.reduce((t, g) => t + g.children.length, 0);
    assert(
      teacherBRes.status === 200 && teacherBTotal === 1 && teacherBRes.data[0].sectionId === ids.section2,
      '12. teacherB sees only section2 children'
    );

    assert(
      (await http('GET', '/classes/999999/children', tokens.admin)).status === 404,
      '13. missing class = 404'
    );

    const secretaryRes = await http('GET', `/classes/${ids.classRoom}/children`, tokens.secretary);
    assert(secretaryRes.status === 200, '14. secretary GET class children = 200');

    const emailLeak = JSON.stringify(adminRes.data).includes('@');
    assert(!emailLeak, '15. class children payload carries no email');

    const noSectionChild = await db(
      'SELECT COUNT(*) AS c FROM Children WHERE classID = ? AND section_id IS NULL',
      [ids.classRoom]
    );
    assert(
      Number(noSectionChild[0].c) === 0 && adminRes.data.every((g) => g.sectionId !== null),
      '16. groups exclude null-section children in this dataset'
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
