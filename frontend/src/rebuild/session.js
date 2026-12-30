// Only an opaque session token is kept in sessionStorage; never persist personal,
// child, attendance or registration data in browser storage.
export function clearSensitiveCache() {
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) {
      if (key.startsWith("app_") || key === "auth_user" || (store === localStorage && key === "auth_token")) {
        store.removeItem(key);
      }
    }
  }
}

export function clearSession() {
  clearSensitiveCache();
  sessionStorage.removeItem("auth_token");
}

export function saveSession(token) {
  clearSession();
  if (token) sessionStorage.setItem("auth_token", token);
}
