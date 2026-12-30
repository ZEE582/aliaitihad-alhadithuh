import { createContext, useContext, useState, useEffect } from "react";
import { api, getAuthToken, setForcedPasswordMode } from "../services/api";
import { clearSession, clearSensitiveCache, saveSession } from "../rebuild/session";
import { strings as S } from "../constants/strings";

const UserContext = createContext(null);

export function UserProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  // التحقق من الجلسة عند الإقلاع عبر الخادم؛ لا تُقرأ بيانات الحساب من التخزين المحلي
  useEffect(() => {
    let cancelled = false;
    clearSensitiveCache();
    if (!getAuthToken()) {
      setInitializing(false);
      return;
    }
    (async () => {
      try {
        const data = await api.get("/auth/me");
        if (!cancelled) setUser(data.user);
      } catch {
        if (!cancelled) clearSession();
      } finally {
        if (!cancelled) setInitializing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setForcedPasswordMode(!!user?.mustChangePassword);
  }, [user?.mustChangePassword]);

  const loginWithCredentials = async (username, password) => {
    setLoading(true);
    setAuthError(null);
    try {
      const data = await api.post("/auth/login", { username, password });
      saveSession(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message || S.context.auth.loginFailedFallback);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (err) {
      console.error("Logout Error:", err.message);
    }
    clearSession();
    setForcedPasswordMode(false);
    setUser(null);
  };

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
      setForcedPasswordMode(false);
      setUser(null);
    };
    const handlePasswordChangeRequired = () => {
      setUser((prev) => (prev ? { ...prev, mustChangePassword: true } : prev));
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    window.addEventListener("auth:password-change-required", handlePasswordChangeRequired);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
      window.removeEventListener("auth:password-change-required", handlePasswordChangeRequired);
    };
  }, []);

  const updateUser = async (formData) => {
    if (!user) throw new Error(S.context.auth.loginFailedFallback);
    const payload = {};
    if (formData.fullName !== undefined) payload.fullName = formData.fullName;
    if (formData.phone !== undefined) payload.phone = formData.phone;
    if (user.activeRole === "admin" && formData.email !== undefined) payload.email = formData.email;
    const data = await api.put(`/users/${user.id}`, payload);
    setUser((prev) => ({ ...prev, ...data }));
    return data;
  };

  const changePassword = async (currentPassword, newPassword) => {
    if (!user) throw new Error(S.context.auth.loginFailedFallback);
    const data = await api.post("/auth/password", { currentPassword, newPassword });
    setUser((prev) => ({ ...prev, ...data, mustChangePassword: false }));
    setForcedPasswordMode(false);
    window.dispatchEvent(new Event("auth:password-changed"));
    return data;
  };

  const switchRole = async (role) => {
    const data = await api.post("/auth/role", { role });
    clearSensitiveCache();
    setUser(data);
    window.dispatchEvent(new Event("auth:role-changed"));
    return data;
  };

  return (
    <UserContext.Provider
      value={{
        user,
        initializing,
        loading,
        authError,
        loginWithCredentials,
        logout,
        updateUser,
        changePassword,
        switchRole,
      }}
    >
      {initializing ? (
        <div
          dir="rtl"
          className="min-h-screen w-full flex items-center justify-center"
          style={{ backgroundColor: "#FBF7EF" }}
        >
          <p className="text-sm" style={{ color: "#7A8580" }}>
            جارٍ التحميل...
          </p>
        </div>
      ) : (
        children
      )}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error("useUser لازم تستخدم جوا UserProvider");
  }
  return ctx;
}
