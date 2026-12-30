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

function utcDay(offsetDays) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays));
  return d.toISOString().slice(0, 10);
}

function httpFrom(host, port) {
  return async (method, apiPath, token, body) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`http://${host}:${port}/api${apiPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
  };
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, tokens } = ctx;
    const httpLocalhost = httpFrom('localhost', harness.TEST_PORT);

    const noField = await http('POST', '/registration-requests', null, {
      childName: 'No Date Child',
      fatherPhone: '0597000001',
      fatherNationalId: '880000001'
    });
    assert(noField.status === 201, '1. request without the field = 201');

    const withField = await http('POST', '/registration-requests', null, {
      childName: 'With Date Child',
      fatherPhone: '0597000002',
      fatherNationalId: '880000002',
      enrollDate: utcDay(30)
    });
    assert(withField.status === 201, '2. request with a legacy enrollDate payload still succeeds = 201');

    const badField = await http('POST', '/registration-requests', null, {
      childName: 'Bad Date Child',
      fatherPhone: '0597000003',
      fatherNationalId: '880000003',
      enrollDate: 'not-a-date'
    });
    assert(badField.status === 201, '3. malformed enrollDate is ignored (no validation error) = 201');

    const twinsReq = await httpLocalhost('POST', '/registration-requests', null, {
      childName: 'Twin Main',
      fatherPhone: '0597000004',
      fatherNationalId: '880000004',
      enrollDate: utcDay(60),
      twins: [
        { name: 'Twin One', enrollDate: utcDay(60) },
        { name: 'Twin Two', enrollDate: utcDay(90) }
      ]
    });
    assert(twinsReq.status === 201, '4. request with object twins (carrying dates) = 201');

    const legacyTwins = await httpLocalhost('POST', '/registration-requests', null, {
      childName: 'Legacy Twins Child',
      twins: ['Legacy Twin A', 'Legacy Twin B']
    });
    assert(legacyTwins.status === 201, '5. legacy plain-string twins still accepted = 201');

    const storedData = await db('SELECT data FROM RegistrationRequests WHERE id = ?', [withField.data.id]);
    const parsedData = JSON.parse(storedData[0].data || '{}');
    assert(!Object.prototype.hasOwnProperty.call(parsedData, 'enrollDate'), '6. enrollDate is not stored in data');

    const storedTwins = await db('SELECT twins FROM RegistrationRequests WHERE id = ?', [twinsReq.data.id]);
    const parsedTwins = JSON.parse(storedTwins[0].twins || 'null');
    assert(
      Array.isArray(parsedTwins) && parsedTwins.every((t) => typeof t === 'string'),
      '7. twin objects are stored as plain names (dates dropped)'
    );

    const list = await http('GET', '/registration-requests', tokens.admin);
    assert(list.status === 200 && Array.isArray(list.data), '8. admin GET /registration-requests = 200');

    const withFieldRow = list.data.find((r) => r.id === withField.data.id);
    assert(!Object.prototype.hasOwnProperty.call(withFieldRow, 'enrollDate'), '9. list does not return enrollDate for new requests');

    const twinsRow = list.data.find((r) => r.id === twinsReq.data.id);
    assert(
      Array.isArray(twinsRow?.twins) &&
        twinsRow.twins.length === 2 &&
        twinsRow.twins.every((t) => typeof t === 'string'),
      '10. twins are returned as names only'
    );

    const secRow = list.data.find((r) => r.id === noField.data.id);
    const secretaryList = await http('GET', '/registration-requests', tokens.secretary);
    assert(secretaryList.status === 200 && !!secretaryList.data.find((r) => r.id === secRow.id), '11. secretary list works');

    const legacyDb = await http('GET', '/registration-requests', tokens.admin);
    assert(legacyDb.status === 200, '12. list still loads');

    await db('UPDATE RegistrationRequests SET data = ? WHERE id = ?', [
      JSON.stringify({ gender: 'Male', enrollDate: utcDay(15), address: 'Old St' }),
      noField.data.id
    ]);
    await db('UPDATE RegistrationRequests SET twins = ? WHERE id = ?', [
      JSON.stringify([{ name: 'Old Twin', enrollDate: utcDay(20) }, 'Plain Old Twin']),
      noField.data.id
    ]);

    const legacyList = await http('GET', '/registration-requests', tokens.admin);
    assert(legacyList.status === 200, '13. list with a legacy record (containing enrollDate) loads without errors');
    const legacyRow = legacyList.data.find((r) => r.id === noField.data.id);
    assert(
      legacyRow && !Object.prototype.hasOwnProperty.call(legacyRow, 'enrollDate') && legacyRow.address === 'Old St',
      '14. legacy enrollDate is stripped while other data is preserved'
    );
    assert(
      Array.isArray(legacyRow.twins) &&
        legacyRow.twins.length === 2 &&
        legacyRow.twins.every((t) => typeof t === 'string') &&
        legacyRow.twins.includes('Old Twin') &&
        legacyRow.twins.includes('Plain Old Twin'),
      '15. legacy twin objects are flattened to names on read'
    );

    const approve = await http('PUT', `/registration-requests/${twinsReq.data.id}`, tokens.admin, {
      status: 'approved'
    });
    assert(approve.status === 200, '16. approving a twins request = 200');

    const childRows = await db(
      `SELECT c.PersonID FROM Children c
       JOIN Child_Guardians cg ON cg.child_PersonID = c.PersonID
       JOIN Guardians g ON g.GID = cg.GID
       JOIN Users u ON u.id = g.userId
       WHERE u.username = ?`,
      ['880000004@kg.alittihad']
    );
    assert(childRows.length === 3, '17. approval created the main child and both twins');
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
