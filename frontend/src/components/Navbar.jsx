import { strings as S } from "../constants/strings";
import { useState } from "react";
import { Bell, LogOut, UserCircle } from "lucide-react";
import { useUser } from "../context/UserContext";
import { useNotifications } from "../context/NotificationsContext";
import { useToast } from "../context/ToastContext";
import { formatShortDate, formatClock } from "../utils/dates";

const formatNotificationDate = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return `${formatShortDate(date)} ${formatClock(date)}`;
};

export default function Navbar({ title = S.common.dashboard, onNavigate, onLogout }) {
  const { user, switchRole } = useUser();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { showError } = useToast();
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const list = notifications.slice(0, 20);

  const handleOpenNotification = (notification) => {
    markAsRead(notification.id);
    setNotifOpen(false);
    if (notification.link && onNavigate) {
      onNavigate(notification.link);
    }
  };

  return (
    <header
      dir="rtl"
      className="w-full flex items-center justify-between px-6 py-4 relative"
      style={{ backgroundColor: "#FFFFFF", borderBottom: "1px solid #EDE7D9" }}
    >
      <h2 className="text-lg font-bold" style={{ color: "#2F3A36" }}>
        {title}
      </h2>

      <div className="flex items-center gap-4">
        {user?.roles?.length > 1 && (
          <label className="flex items-center gap-2 text-xs" style={{ color: "#5B655F" }}>
            الدور الفعّال
            <select
              aria-label="الدور الفعال"
              className="rounded-xl py-1.5 px-2 text-xs outline-none"
              style={{ border: "1px solid #E2DCCC", backgroundColor: "#FCFAF4", color: "#2F3A36" }}
              value={user.activeRole}
              onChange={(e) => switchRole(e.target.value).catch((err) => showError(err.message))}
            >
              {user.roles.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
          </label>
        )}

        {/* الإشعارات -- مبنية على جدول الإشعارات الحقيقي */}
        <div className="relative">
          <button
            onClick={() => { setNotifOpen((v) => !v); setMenuOpen(false); }}
            className="relative w-9 h-9 rounded-full flex items-center justify-center"
            style={{ backgroundColor: "#FCFAF4" }}
          >
            <Bell size={18} style={{ color: "#4A5551" }} />
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                style={{ backgroundColor: "#C25B4A" }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              className="absolute left-0 top-12 w-80 rounded-xl overflow-hidden z-50 shadow-lg"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
            >
              <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid #F3EFE3" }}>
                <p className="text-sm font-bold" style={{ color: "#2F3A36" }}>{S.sidebar.notificationsTitle}</p>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="text-xs font-medium"
                    style={{ color: "#4C8577" }}
                  >
                    {S.sidebar.markAllRead}
                  </button>
                )}
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-center py-6" style={{ color: "#A8B0AB" }}>{S.sidebar.noNotifications}</p>
              ) : (
                <ul className="max-h-80 overflow-y-auto">
                  {list.map((n) => (
                    <li key={n.id} style={{ borderBottom: "1px solid #F3EFE3", backgroundColor: n.isRead ? "#FFFFFF" : "#FCFAF4" }}>
                      <button
                        onClick={() => handleOpenNotification(n)}
                        className="w-full text-right px-4 py-3 text-sm"
                      >
                        <p className="font-semibold" style={{ color: "#2F3A36" }}>{n.title}</p>
                        {n.body && (
                          <p className="mt-0.5 truncate" style={{ color: "#4A5551" }}>{n.body}</p>
                        )}
                        <p className="text-xs mt-1" style={{ color: "#A8B0AB" }}>{formatNotificationDate(n.createdAt)}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* قائمة المستخدم */}
        <div className="relative">
          <button
            onClick={() => { setMenuOpen((v) => !v); setNotifOpen(false); }}
            className="flex items-center gap-2"
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold"
              style={{ backgroundColor: "#4C8577", color: "#FBF7EF" }}
            >
              {(user?.fullName || "").charAt(3) || (user?.fullName || "").charAt(0)}
            </div>
            <span className="text-sm font-medium hidden sm:block" style={{ color: "#2F3A36" }}>
              {user?.fullName || ""}
            </span>
          </button>

          {menuOpen && (
            <div
              className="absolute left-0 top-12 w-48 rounded-xl overflow-hidden z-50 shadow-lg"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
            >
              <button
                onClick={() => { setMenuOpen(false); onNavigate && onNavigate("profile"); }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-right"
                style={{ color: "#4A5551" }}
              >
                <UserCircle size={16} />
                {S.common.profile}
              </button>
              <button
                onClick={() => { setMenuOpen(false); onLogout && onLogout(); }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-right"
                style={{ color: "#C25B4A" }}
              >
                <LogOut size={16} />
                {S.common.logout}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}