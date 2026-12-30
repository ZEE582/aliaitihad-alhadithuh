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

    const baseChildPayload = {
      F_name: 'Temp',
      L_name: 'Child',
      gender: 'Male',
      birth_date: '2022-05-05',
      classID: ids.classRoom,
      section_id: ids.section1
    };

    async function childCount(childId) {
      const rows = await db('SELECT COUNT(*) AS c FROM Children WHERE PersonID = ?', [childId]);
      return Number(rows[0].c);
    }

    assert((await http('POST', '/children', null, baseChildPayload)).status === 401, '1. POST /children without token = 401');
    assert((await http('PUT', `/children/${ids.childA}`, null, { F_name: 'X' })).status === 401, '2. PUT /children without token = 401');

    const teacherCreate = await http('POST', '/children', tokens.teacherA, baseChildPayload);
    assert(teacherCreate.status === 403, '3. teacher POST /children = 403');

    const teacherUpdate = await http('PUT', `/children/${ids.childA}`, tokens.teacherA, { F_name: 'Child', L_name: 'Ay' });
    assert(teacherUpdate.status === 403, '4. teacher PUT /children/:id = 403');

    const teacherHealth = await http('PUT', `/children/${ids.childA}/health`, tokens.teacherA, { Diseases: '', vaccinations: '', allergies: '' });
    assert(teacherHealth.status === 403, '5. teacher PUT /children/:id/health = 403');

    const teacherDelete = await http('DELETE', `/children/${ids.childA}`, tokens.teacherA);
    assert(teacherDelete.status === 403, '6. teacher DELETE /children/:id = 403');

    const teacherPlacement = await http('PUT', `/children/${ids.childA}/placement`, tokens.teacherA, { section_id: ids.section2 });
    assert(teacherPlacement.status === 403, '7. teacher PUT /children/:id/placement = 403');

    const teacherList = await http('GET', '/children', tokens.teacherA);
    assert(teacherList.status === 200 && Array.isArray(teacherList.data) && teacherList.data.length === 1, '8. teacher GET /children still scoped to her section (read-only intact)');
    const teacherRead = await http('GET', `/children/${ids.childA}`, tokens.teacherA);
    assert(teacherRead.status === 200, '9. teacher GET /children/:id read-only = 200');

    const parentCreate = await http('POST', '/children', tokens.parentA, baseChildPayload);
    assert(parentCreate.status === 403, '10. parent POST /children = 403');
    const parentUpdate = await http('PUT', `/children/${ids.childA}`, tokens.parentA, { F_name: 'Child' });
    assert(parentUpdate.status === 403, '11. parent PUT /children/:id = 403');
    const parentDelete = await http('DELETE', `/children/${ids.childA}`, tokens.parentA);
    assert(parentDelete.status === 403, '12. parent DELETE /children/:id = 403');
    const parentList = await http('GET', '/children', tokens.parentA);
    assert(parentList.status === 200 && Array.isArray(parentList.data) && parentList.data.length === 1, '13. parent GET /children still scoped to own child');

    const secretaryUpdate = await http('PUT', `/children/${ids.childA}`, tokens.secretary, { F_name: 'Child', L_name: 'Ay Updated' });
    assert(secretaryUpdate.status === 200, '14. secretary PUT /children/:id = 200');

    const secretaryHealth = await http('PUT', `/children/${ids.childA}/health`, tokens.secretary, { Diseases: '', vaccinations: '', allergies: '' });
    assert(secretaryHealth.status === 200, '15. secretary PUT /children/:id/health = 200');

    const secretaryCreate = await http('POST', '/children', tokens.secretary, baseChildPayload);
    assert(secretaryCreate.status === 201, '16. secretary POST /children = 201');
    const createdChildId = secretaryCreate.data?.PersonID || secretaryCreate.data?.id;

    const secretaryDelete = await http('DELETE', `/children/${ids.childA}`, tokens.secretary);
    assert(secretaryDelete.status === 403, '17. secretary DELETE /children/:id = 403 (admin only)');

    const secretaryPlacement = await http('PUT', `/children/${ids.childA}/placement`, tokens.secretary, { section_id: ids.section2 });
    assert(secretaryPlacement.status === 403, '18. secretary PUT /children/:id/placement = 403 (admin only)');

    const adminUpdate = await http('PUT', `/children/${ids.childA}`, tokens.admin, { F_name: 'Child', L_name: 'Ay' });
    assert(adminUpdate.status === 200, '19. admin PUT /children/:id = 200');

    const adminPlacement = await http('PUT', `/children/${ids.childA}/placement`, tokens.admin, { section_id: ids.section1 });
    assert(adminPlacement.status === 200, '20. admin PUT /children/:id/placement = 200');

    const adminCreate = await http('POST', '/children', tokens.admin, baseChildPayload);
    assert(adminCreate.status === 201, '21. admin POST /children = 201');

    const adminDeleteCreated = await http('DELETE', `/children/${createdChildId}`, tokens.admin);
    assert(adminDeleteCreated.status === 200 && (await childCount(createdChildId)) === 0, '22. admin DELETE /children/:id = 200 and child removed');

    const adminDeleteCreated2 = await http('DELETE', `/children/${adminCreate.data?.PersonID || adminCreate.data?.id}`, tokens.admin);
    assert(adminDeleteCreated2.status === 200, '23. admin can delete the second created child');

    const deletePlacedChild = await http('DELETE', `/children/${ids.childA}`, tokens.admin);
    assert(deletePlacedChild.status === 409, '24. deleting a child with guardian/attendance links = 409');
    assert((await childCount(ids.childA)) === 1, '25. linked child stays intact after blocked delete');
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
