import { strings as S } from "../constants/strings";
import {
  LayoutDashboard,
  Baby,
  Users,
  GraduationCap,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  StickyNote,
  FileBarChart,
  UserCircle,
  Settings,
  LogOut,
  MessageSquare,
  ClipboardList,
  UserCog,
  MessageCircle,
} from "lucide-react";

import { useUser } from "../context/UserContext";
import { canOpen } from "../rebuild/permissions";

// ======================================================
// Navigation حسب الدور
// ======================================================

const NAV_BY_ROLE = {
  // ====================================================
  // المدير
  // ====================================================

  admin: [
    {
      key: "dashboard",
      label: S.common.dashboard,
      icon: LayoutDashboard,
    },

    {
      key: "children",
      label: S.common.children,
      icon: Baby,
    },

    {
      key: "parents",
      label: S.common.parents,
      icon: Users,
    },

    {
      key: "teachers",
      label: S.common.teachers,
      icon: GraduationCap,
    },

    {
      key: "users",
      label: S.common.users,
      icon: UserCog,
    },

    {
      key: "classes",
      label: S.common.classes,
      icon: BookOpen,
    },

    {
      key: "subjects",
      label: S.common.subjects,
      icon: BookOpen,
    },

    {
      key: "sessions",
      label: S.common.sessions,
      icon: CalendarClock,
    },

    {
      key: "attendance",
      label: S.common.attendance,
      icon: ClipboardCheck,
    },

    {
      key: "notes",
      label: S.common.notes,
      icon: StickyNote,
    },

    {
      key: "messages",
      label: S.common.messages,
      icon: MessageSquare,
    },

    {
      key: "admin-messages",
      label: S.common.adminMessages,
      icon: MessageCircle,
    },

    {
      key: "registration-requests",
      label: S.common.registrationRequests,
      icon: ClipboardList,
    },

    {
      key: "reports",
      label: S.common.reports,
      icon: FileBarChart,
    },
  ],

  // ====================================================
  // المعلم
  // ====================================================

  teacher: [
    {
      key: "dashboard",
      label: S.common.dashboard,
      icon: LayoutDashboard,
    },

    {
      key: "children",
      label: S.sidebar.myClassStudents,
      icon: Baby,
    },

    {
      key: "attendance",
      label: S.common.attendance,
      icon: ClipboardCheck,
    },

    {
      key: "classes",
      label: S.common.classes,
      icon: BookOpen,
    },

    {
      key: "subjects",
      label: S.common.subjects,
      icon: BookOpen,
    },

    {
      key: "notes",
      label: S.common.notes,
      icon: StickyNote,
    },

    {
      key: "sessions",
      label: S.sidebar.mySchedule,
      icon: CalendarClock,
    },

    {
      key: "messages",
      label: S.common.messages,
      icon: MessageSquare,
    },

    {
      key: "admin-messages",
      label: S.common.adminMessages,
      icon: MessageCircle,
    },

    {
      key: "reports",
      label: S.common.reports,
      icon: FileBarChart,
    },
  ],

  // ====================================================
  // السكرتير
  // ====================================================

  secretary: [
    {
      key: "dashboard",
      label: S.common.dashboard,
      icon: LayoutDashboard,
    },

    {
      key: "registration-requests",
      label: S.common.registrationRequests,
      icon: ClipboardList,
    },

    {
      key: "children",
      label: S.common.children,
      icon: Baby,
    },

    {
      key: "parents",
      label: S.common.parents,
      icon: Users,
    },

    {
      key: "teachers",
      label: S.common.teachers,
      icon: GraduationCap,
    },

    {
      key: "users",
      label: S.common.users,
      icon: UserCog,
    },

    {
      key: "attendance",
      label: S.common.attendance,
      icon: ClipboardCheck,
    },

    {
      key: "notes",
      label: S.common.notes,
      icon: StickyNote,
    },

    {
      key: "messages",
      label: S.common.messages,
      icon: MessageSquare,
    },

    {
      key: "reports",
      label: S.common.reports,
      icon: FileBarChart,
    },

    {
      key: "classes",
      label: S.common.classes,
      icon: BookOpen,
    },

    {
      key: "subjects",
      label: S.common.subjects,
      icon: BookOpen,
    },

    {
      key: "sessions",
      label: S.common.sessions,
      icon: CalendarClock,
    },

    {
      key: "admin-messages",
      label: S.common.adminMessages,
      icon: MessageCircle,
    },
  ],

  // ====================================================
  // ولي الأمر
  // ====================================================

  parent: [
    {
      key: "children",
      label: S.sidebar.myChildFile,
      icon: Baby,
    },

    {
      key: "attendance",
      label: S.sidebar.attendanceLog,
      icon: ClipboardCheck,
    },

    {
      key: "notes",
      label: S.common.notes,
      icon: StickyNote,
    },

    {
      key: "messages",
      label: S.common.messages,
      icon: MessageSquare,
    },

    {
      key: "admin-messages",
      label: S.common.adminMessages,
      icon: MessageCircle,
    },

    {
      key: "reports",
      label: S.common.reports,
      icon: FileBarChart,
    },
  ],
};

// ======================================================
// Bottom Items
// ======================================================

const bottomItems = [
  {
    key: "profile",
    label: S.common.profile,
    icon: UserCircle,
  },

  {
    key: "settings",
    label: S.common.settings,
    icon: Settings,
  },
];

// ======================================================
// Sidebar
// ======================================================

export default function Sidebar({
  activePage = "dashboard",
  onNavigate,
  onLogout,
}) {
  const { user } = useUser();

  const existing = NAV_BY_ROLE[user?.roleType] || [];
  const additions = [
    { key: "academic", label: "السنة والتقويم", icon: CalendarClock },
    { key: "teacher-attendance", label: "حضور المعلمات", icon: ClipboardCheck },
    { key: "audit", label: "سجل العمليات", icon: ClipboardList },
  ];
  const navItems = [...existing, ...additions.filter((item) => !existing.some((old) => old.key === item.key))]
    .filter((item) => canOpen(user?.roleType, item.key));
  const visibleBottom = bottomItems.filter((item) => canOpen(user?.roleType, item.key));

  // ======================================================
  // Render Navigation Item
  // ======================================================

  const renderItem = ({
    key,
    label,
    icon: Icon,
  }) => {
    const isActive =
      activePage === key;

    return (
      <button
        key={key}
        type="button"
        onClick={() =>
          onNavigate &&
          onNavigate(key)
        }
        className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition text-right"
        style={{
          backgroundColor:
            isActive
              ? "#4C8577"
              : "transparent",

          color: isActive
            ? "#FBF7EF"
            : "#4A5551",
        }}
      >
        <Icon
          size={18}
          strokeWidth={2}
        />

        <span>
          {label}
        </span>
      </button>
    );
  };

  return (
    <aside
      dir="rtl"
      className="h-screen w-64 flex flex-col shrink-0 px-4 py-6"
      style={{
        backgroundColor:
          "#FFFFFF",

        borderLeft:
          "1px solid #EDE7D9",
      }}
    >
      {/* ==================================================
          Logo
      ================================================== */}

      <div className="flex items-center gap-3 px-2 mb-8">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor:
              "#4C8577",
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 32 32"
            fill="none"
          >
            <circle
              cx="16"
              cy="10"
              r="5"
              fill="#FBF7EF"
            />

            <path
              d="M6 27C6 20.925 10.477 16 16 16C21.523 16 26 20.925 26 27"
              stroke="#FBF7EF"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div>
          <p
            className="text-sm font-bold"
            style={{
              color: "#2F3A36",
            }}
          >
            {S.common.appName}
          </p>

          <p
            className="text-xs"
            style={{
              color: "#A8B0AB",
            }}
          >
            {user?.roleType ||
              S.sidebar.adminPanelFallback}
          </p>
        </div>
      </div>

      {/* ==================================================
          Main Navigation
      ================================================== */}

      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto">
        {navItems.map(
          renderItem
        )}
      </nav>

      {/* ==================================================
          Bottom Navigation
      ================================================== */}

      <div
        className="flex flex-col gap-1 pt-4 mt-4"
        style={{
          borderTop:
            "1px solid #EDE7D9",
        }}
      >
        {visibleBottom.map(
          renderItem
        )}

        {/* Logout */}

        <button
          type="button"
          onClick={() => onLogout && onLogout()}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition text-right"
          style={{
            color: "#C25B4A",
          }}
        >
          <LogOut
            size={18}
            strokeWidth={2}
          />

          <span>
            {S.common.logout}
          </span>
        </button>
      </div>
    </aside>
  );
}
