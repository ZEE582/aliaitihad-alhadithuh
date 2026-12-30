import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { api, getAuthToken } from "../services/api";
import { canOpen } from "../rebuild/permissions";
import { useUser } from "./UserContext";

const NotificationsContext = createContext(null);

const POLL_INTERVAL = 30000;

const linkFor = (n, roleType) => {
  const candidate = n.link || (n.targetType === "child" ? "children"
    : n.targetType === "message" ? "messages"
      : n.targetType === "note" ? "notes"
        : n.targetType === "registration" ? "registration-requests"
          : n.warningId ? "attendance" : null);
  return candidate && canOpen(roleType, candidate) ? candidate : null;
};

export function NotificationsProvider({ children }) {
  const { user } = useUser();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (!getAuthToken() || inFlight.current) return;
    inFlight.current = true;
    try {
      const rows = await api.get("/notifications");
      const normalized = Array.isArray(rows) ? rows.map((n) => ({
        ...n,
        id: n.notificationId,
        isRead: !!n.readAt,
        link: linkFor(n, user?.roleType),
      })) : [];
      setNotifications(normalized);
      setUnreadCount(normalized.filter((n) => !n.isRead).length);
    } catch (err) {
      console.error("API Fetch Notifications Error:", err.message);
    } finally {
      inFlight.current = false;
    }
  }, [user?.roleType]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [refresh]);

  const markAsRead = useCallback(async (id) => {
    const target = notifications.find((n) => n.id === id);
    if (target && target.isRead) return;
    try {
      await api.put(`/notifications/${id}/read`, {});
      await refresh();
    } catch (err) {
      console.error("API Mark Notification Read Error:", err.message);
    }
  }, [notifications, refresh]);

  const markAllAsRead = useCallback(async () => {
    try {
      await Promise.all(notifications.filter((n) => !n.isRead)
        .map((n) => api.put(`/notifications/${n.id}/read`, {})));
      await refresh();
    } catch (err) {
      console.error("API Mark All Notifications Read Error:", err.message);
    }
  }, [notifications, refresh]);

  return (
    <NotificationsContext.Provider
      value={{ notifications, unreadCount, refresh, markAsRead, markAllAsRead }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error("useNotifications لازم تستخدم جوا NotificationsProvider");
  }
  return ctx;
}
