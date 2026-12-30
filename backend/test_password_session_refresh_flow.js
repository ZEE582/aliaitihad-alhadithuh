const path = require('path');
const fs = require('fs');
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

function loadApiModule(baseUrl) {
  const readSource = (...parts) =>
    fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');

  const transform = (src) =>
    src
      .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
      .replace(/export default api;?/g, '')
      .replace(/export\s+const\s+/g, 'const ')
      .replace(/export\s+function\s+/g, 'function ')
      .replace(/export\s+/g, '');

  const transformed = `${transform(readSource('frontend', 'src', 'utils', 'dates.js'))}\n${transform(
    readSource('frontend', 'src', 'services', 'api.js')
  )}`;

  const store = new Map();
  const sandbox = {
    process: { env: { REACT_APP_API_URL: baseUrl } },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    },
    window: {
      _events: {},
      dispatchEvent(evt) {
        (this._events[evt.type] || []).forEach((fn) => fn(evt));
      },
      addEventListener(type, fn) {
        this._events[type] = this._events[type] || [];
        this._events[type].push(fn);
      }
    },
    fetch,
    console
  };

  const factory = new Function(
    'process',
    'localStorage',
    'window',
    'fetch',
    'console',
    `${transformed}; return { api, apiFetch, setForcedPasswordMode, isForcedPasswordMode, PASSWORD_CHANGE_REQUIRED };`
  );

  const mod = factory(sandbox.process, sandbox.localStorage, sandbox.window, sandbox.fetch, sandbox.console);
  mod.__storage = store;
  return mod;
}

async function run() {
  const ctx = await harness.init();

  try {
    const { http, db, ids, creds, tokens, baseUrl } = ctx;

    const adminCreate = await http('POST', '/users', tokens.admin, {
      fullName: 'Session Refresh Teacher',
      roleType: 'teacher',
      phone: '0597000777',
      nationalId: '9077777777'
    });
    const tempUsername = adminCreate.data.user.username;
    const tempPassword = adminCreate.data.tempPassword;
    const newUserId = adminCreate.data.user.id;

    const login = await http('POST', '/auth/login', null, {
      username: tempUsername,
      password: tempPassword
    });

    assert(
      login.status === 200 && login.data.user.mustChangePassword === true && !!login.data.token,
      '1. forced login returns a token and mustChangePassword = true'
    );

    const forcedToken = login.data.token;

    const mod = loadApiModule(baseUrl);
    const browser = {
      toasts: [],
      requests: [],
      forbidden: []
    };
    const originalFetch = global.fetch;
    global.fetch = async (url, opts) => {
      const u = String(url);
      const method = (opts && opts.method) || 'GET';
      const res = await originalFetch(url, opts);
      const entry = { url: u, method, status: res.status };
      browser.requests.push(entry);
      if (res.status === 403) browser.forbidden.push(entry);
      return res;
    };

    mod.apiFetch.__sim = true;

    const simulatedApi = {
      get: (e) => mod.apiFetch(e, { method: 'GET' }),
      post: (e, b) => mod.apiFetch(e, { method: 'POST', body: JSON.stringify(b) }),
      put: (e, b) => mod.apiFetch(e, { method: 'PUT', body: JSON.stringify(b) })
    };

    const clientGet = async (endpoint, swallow) => {
      try {
        return await simulatedApi.get(endpoint);
      } catch (err) {
        if (err.suppressed) return null;
        if (!swallow) browser.toasts.push('error');
        return null;
      }
    };

    const contextEndpoints = [
      '/sessions', '/subjects', '/notes', '/attendance', '/messages',
      '/classes', '/sections', '/teachers', '/parents', '/children', '/dashboard'
    ];

    mod.setForcedPasswordMode(true);

    mod.__storage.set('auth_token', forcedToken);

    const beforeCount = browser.forbidden.length;
    for (const ep of contextEndpoints) {
      await clientGet(ep);
    }
    assert(
      browser.forbidden.length - beforeCount === 0,
      '2. while forced, no context request produces a 403 (requests are gated)'
    );
    assert(browser.toasts.length === 0, '3. while forced, zero error toasts are produced');

    let realForbidden = null;
    try {
      await simulatedApi.get('/users');
    } catch (err) {
      realForbidden = err;
    }
    assert(
      realForbidden && realForbidden.suppressed === true && realForbidden.code === mod.PASSWORD_CHANGE_REQUIRED,
      '4. a would-be protected call while forced is short-circuited with a suppressed PASSWORD_CHANGE_REQUIRED error'
    );

    const wrongChange = await http('PUT', `/users/${newUserId}`, forcedToken, {
      currentPassword: 'DefinitelyWrong1',
      newPassword: 'BrandNew@123'
    });
    assert(wrongChange.status === 403, '5. wrong current password returns 403 (modal stays open in the client)');

    const stillForced = await http('GET', '/auth/me', forcedToken);
    assert(
      stillForced.data.user.mustChangePassword === true,
      '6. after a failed change the forced flag remains set (banner + modal remain)'
    );

    const blockedBackend = await http('GET', '/children', forcedToken);
    assert(
      blockedBackend.status === 403 && blockedBackend.data.code === 'PASSWORD_CHANGE_REQUIRED',
      '7. backend still blocks protected routes before the change'
    );

    const change = await http('PUT', `/users/${newUserId}`, forcedToken, {
      currentPassword: tempPassword,
      newPassword: 'BrandNew@123'
    });
    assert(
      change.status === 200 && change.data.mustChangePassword === false,
      '8. successful change returns the updated user with mustChangePassword = false'
    );
    assert(
      !!change.data.token && typeof change.data.token === 'string',
      '9. successful change returns a fresh token'
    );

    const meOldToken = await http('GET', '/auth/me', forcedToken);
    assert(
      meOldToken.status === 200 && meOldToken.data.user.mustChangePassword === false,
      '10. the old token already reflects the change (flag read from DB, not token)'
    );

    const meNewToken = await http('GET', '/auth/me', change.data.token);
    assert(meNewToken.status === 200, '11. the new token is valid');

    mod.setForcedPasswordMode(false);
    mod.__storage.set('auth_token', change.data.token);
    const afterCount = browser.forbidden.length;
    let childrenAfter = null;
    let childrenError = null;
    try {
      childrenAfter = await simulatedApi.get('/children');
    } catch (err) {
      childrenError = err;
    }
    assert(
      Array.isArray(childrenAfter),
      '12. after unforcing, context requests run and return data without refresh'
    );
    assert(
      browser.forbidden.length - afterCount === 0 && !childrenError,
      '13. no 403 occurs for context requests after the change'
    );

    const oldLogin = await http('POST', '/auth/login', null, {
      username: tempUsername,
      password: tempPassword
    });
    assert(oldLogin.status === 401, '14. the temporary password no longer works after the change');

    const real403 = await http('GET', '/users', tokens.teacherA);
    assert(
      real403.status === 403 && real403.data.code !== 'PASSWORD_CHANGE_REQUIRED',
      '15. a genuine permission 403 keeps its own message (not treated as forced)'
    );

    await db('UPDATE Users SET mustChangePassword = 1 WHERE id = ?', [newUserId]);
    const refetchForced = await http('GET', '/auth/me', change.data.token);
    assert(
      refetchForced.data.user.mustChangePassword === true,
      '16. forced state can still be re-detected on the next session check'
    );

    const relogin = await http('POST', '/auth/login', null, {
      username: tempUsername,
      password: 'BrandNew@123'
    });
    assert(
      relogin.status === 200 && relogin.data.user.mustChangePassword === true,
      '17. re-login with the new password reports the persisted forced flag'
    );

    const clearForced = await http('PUT', `/users/${newUserId}`, relogin.data.token, {
      currentPassword: 'BrandNew@123',
      newPassword: 'FinalPass@123'
    });
    assert(
      clearForced.status === 200 && clearForced.data.mustChangePassword === false,
      '18. completing the change after re-login clears the forced flag'
    );

    global.fetch = originalFetch;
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
