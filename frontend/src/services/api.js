// API Client Service using environment variable REACT_APP_API_URL
import { latinizeDeep } from "../utils/dates";

const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:26043/api";

// Helper to get stored auth token (opaque token in sessionStorage only)
export const getAuthToken = () => {
  return sessionStorage.getItem("auth_token") || "";
};

export const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";

let forcedMode = false;
export const setForcedPasswordMode = (value) => {
  forcedMode = !!value;
};
export const isForcedPasswordMode = () => forcedMode;

const isAllowedWhileForced = (method, path) => {
  if (method === "GET" && path === "/auth/me") return true;
  if (method === "POST" && path === "/auth/logout") return true;
  if (method === "POST" && path === "/auth/password") return true;
  return false;
};

// Core fetch wrapper with auth header & error handling
export const apiFetch = async (endpoint, options = {}) => {
  const token = getAuthToken();
  const headers = {
    ...(!(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${path}`;
  const method = options.method || "GET";

  if (forcedMode && !isAllowedWhileForced(method, path)) {
    const blocked = new Error("Password change required before accessing this resource");
    blocked.status = 403;
    blocked.code = PASSWORD_CHANGE_REQUIRED;
    blocked.suppressed = true;
    throw blocked;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      method,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || `API Error: ${response.statusText}`);
      error.status = response.status;
      error.code = data.code;

      if (response.status === 403 && data.code === PASSWORD_CHANGE_REQUIRED) {
        error.suppressed = true;
        setForcedPasswordMode(true);
        window.dispatchEvent(new Event("auth:password-change-required"));
      }

      if (
        response.status === 401 &&
        path.indexOf("/auth/login") !== 0
      ) {
        window.dispatchEvent(new Event("auth:unauthorized"));
      }

      throw error;
    }

    return latinizeDeep(data);
  } catch (error) {
    console.error(`API Fetch Error [${endpoint}]:`, error.message);
    throw error;
  }
};

// Convenience HTTP methods
export const api = {
  get: (endpoint) => apiFetch(endpoint, { method: "GET" }),
  post: (endpoint, body) => apiFetch(endpoint, { method: "POST", body: JSON.stringify(body) }),
  put: (endpoint, body) => apiFetch(endpoint, { method: "PUT", body: JSON.stringify(body) }),
  patch: (endpoint, body) => apiFetch(endpoint, { method: "PATCH", body: JSON.stringify(body) }),
  delete: (endpoint) => apiFetch(endpoint, { method: "DELETE" }),
  upload: (endpoint, formData) => apiFetch(endpoint, { method: "POST", body: formData })
};

export default api;

