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

    async function userExists(userId) {
      const rows = await db('SELECT COUNT(*) AS c FROM Users WHERE id = ?', [userId]);
      return Number(rows[0].c) > 0;
    }

    async function createUser(roleType, fullName) {
      const res = await http('POST', '/users', tokens.admin, {
        fullName,
        nationalId: String(Math.floor(Math.random() * 900000000) + 100000000),
        phone: '059' + String(Math.floor(Math.random() * 90000000) + 10000000),
        roleType
      });
      return res;
    }

    assert((await http('DELETE', `/users/${ids.teacherA.userId}`)).status === 401, '1. DELETE without token = 401');
    assert((await http('DELETE', `/users/${ids.teacherA.userId}`, tokens.teacherA)).status === 403, '2. teacher DELETE = 403');
    assert((await http('DELETE', `/users/${ids.parentA.userId}`, tokens.parentA)).status === 403, '3. parent DELETE = 403');

    const adminSelf = await http('DELETE', `/users/${ids.admin}`, tokens.admin);
    assert(adminSelf.status === 403 && adminSelf.data?.code === 'cannot_delete_self', '4. admin cannot delete self = 403 cannot_delete_self');

    const secretarySelf = await http('DELETE', `/users/${ids.secretary}`, tokens.secretary);
    assert(secretarySelf.status === 403 && secretarySelf.data?.code === 'cannot_delete_self', '5. secretary cannot delete self = 403 cannot_delete_self');

    const secretaryDeletesAdmin = await http('DELETE', `/users/${ids.admin}`, tokens.secretary);
    assert(secretaryDeletesAdmin.status === 403 && secretaryDeletesAdmin.data?.code === 'cannot_delete_admin', '6. secretary cannot delete admin = 403 cannot_delete_admin');

    const secretary2 = await createUser('secretary', 'Sec Two');
    assert(secretary2.status === 201, '7. admin can create a second secretary');

    const secretaryDeletesSecretary = await http('DELETE', `/users/${secretary2.data.user.id}`, tokens.secretary);
    assert(secretaryDeletesSecretary.status === 403 && secretaryDeletesSecretary.data?.code === 'secretary_forbidden_target', '8. secretary cannot delete another secretary = 403 secretary_forbidden_target');

    const adminDeletesSecretary = await http('DELETE', `/users/${secretary2.data.user.id}`, tokens.admin);
    assert(adminDeletesSecretary.status === 200, '9. admin can delete a secretary');
    assert(!(await userExists(secretary2.data.user.id)), '10. deleted secretary row is gone');

    const teacherNew = await createUser('teacher', 'Temp Teacher');
    assert(teacherNew.status === 201, '11. admin can create a teacher account');

    const secretaryDeletesTeacher = await http('DELETE', `/users/${teacherNew.data.user.id}`, tokens.secretary);
    assert(secretaryDeletesTeacher.status === 200, '12. secretary can delete a teacher');
    assert(!(await userExists(teacherNew.data.user.id)), '13. deleted teacher user row is gone');
    const teacherRows = await db('SELECT COUNT(*) AS c FROM Teachers WHERE userId = ?', [teacherNew.data.user.id]);
    assert(Number(teacherRows[0].c) === 0, '14. deleted teacher profile row is gone');

    const assignedTeacher = await http('DELETE', `/users/${ids.teacherA.userId}`, tokens.admin);
    assert(assignedTeacher.status === 409 && assignedTeacher.data?.code === 'teacher_assigned_section', '15. teacher assigned to a section = 409 teacher_assigned_section');

    const soleGuardian = await http('DELETE', `/users/${ids.parentB.userId}`, tokens.admin);
    assert(soleGuardian.status === 409 && soleGuardian.data?.code === 'parent_sole_guardian', '16. sole guardian parent = 409 parent_sole_guardian');
    const childBRows = await db('SELECT COUNT(*) AS c FROM Children WHERE PersonID = ?', [ids.childB]);
    assert(Number(childBRows[0].c) === 1, '17. child of blocked parent is untouched');

    await db(
      'INSERT INTO Child_Guardians (child_PersonID, GID, RelationTypeID, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())',
      [ids.childB, ids.parentA.guardianId, ids.relationType]
    );
    const sharedGuardian = await http('DELETE', `/users/${ids.parentB.userId}`, tokens.admin);
    assert(sharedGuardian.status === 200, '18. parent with another guardian on the child can be deleted');
    assert(!(await userExists(ids.parentB.userId)), '19. deleted parent user row is gone');
    const remainingChildCount = await db('SELECT COUNT(*) AS c FROM Children');
    assert(Number(remainingChildCount[0].c) === 3, '20. children are not deleted with their guardian');
    const childBGuardians = await db('SELECT COUNT(*) AS c FROM Child_Guardians WHERE child_PersonID = ?', [ids.childB]);
    assert(Number(childBGuardians[0].c) >= 1, '21. child keeps the remaining guardian link');

    const teacherLinked = await createUser('teacher', 'Linked Teacher');
    assert(teacherLinked.status === 201, '22. admin can create a teacher for relation test');
    const teacherProfileRows = await db('SELECT PersonID FROM Teachers WHERE userId = ?', [teacherLinked.data.user.id]);
    const linkedPersonId = teacherProfileRows[0].PersonID;
    const teacherAtt = await http('POST', '/attendance/teachers', tokens.admin, {
      TeacherID: linkedPersonId,
      Date: '2026-10-15',
      Status: 'Present'
    });
    assert(teacherAtt.status === 201, '23. teacher attendance record created for relation test');
    const linkedDelete = await http('DELETE', `/users/${teacherLinked.data.user.id}`, tokens.admin);
    assert(linkedDelete.status === 409 && linkedDelete.data?.code === 'linked_records', '24. user with linked records = 409 linked_records');

    const secretaryList = await http('GET', '/users', tokens.secretary);
    assert(secretaryList.status === 200 && Array.isArray(secretaryList.data) && secretaryList.data.length > 0, '25. secretary can read the users list');
    const parentList = await http('GET', '/users', tokens.parentA);
    assert(parentList.status === 403, '26. parent cannot read the users list = 403');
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
