import { useCallback, useEffect, useRef, useState } from "react";
import {
  Baby,
  Users,
  GraduationCap,
  ClipboardCheck,
  ClipboardList,
  StickyNote,
  MessageSquare,
} from "lucide-react";

import { strings as S } from "../../constants/strings";
import { api } from "../../services/api";
import { formatDateTime } from "../../utils/dates";

import DashboardLayout from "../../layouts/DashboardLayout";

import { useChildren } from "../../context/ChildrenContext";
import { useUser } from "../../context/UserContext";
import { useMessages } from "../../context/MessagesContext";

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div
      className="rounded-2xl p-5 flex items-center gap-4"
      style={{
        backgroundColor: "#FFFFFF",
        border: "1px solid #EDE7D9",
      }}
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{
          backgroundColor: `${color}1A`,
        }}
      >
        <Icon size={20} style={{ color }} />
      </div>

      <div>
        <p
          className="text-xl font-bold"
          style={{ color: "#2F3A36" }}
        >
          {value}
        </p>

        <p
          className="text-xs mt-0.5"
          style={{ color: "#7A8580" }}
        >
          {label}
        </p>
      </div>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <div
      className="rounded-2xl p-5"
      style={{
        backgroundColor: "#FFFFFF",
        border: "1px solid #EDE7D9",
      }}
    >
      <h3
        className="text-sm font-bold mb-4"
        style={{ color: "#2F3A36" }}
      >
        {title}
      </h3>

      {children}
    </div>
  );
}

// ======================================================
// Dashboard المعلم
// ======================================================

function TeacherDashboard({ onNavigate }) {
  const { user } = useUser();
  const { childrenList } = useChildren();
  const { messages } = useMessages();

  // GET /children already scopes children to the teacher's active classes.
  const myStudents = childrenList;

  const myStudentIds = myStudents.map(
    (c) => c.id
  );

  const incomingMessages = messages
    .filter(
      (m) =>
        myStudentIds.includes(m.childId) &&
        m.fromRole === "other"
    )
    .slice(-5)
    .reverse();

  const unreadFromParents = messages.filter(
    (m) =>
      myStudentIds.includes(m.childId) &&
      m.fromRole === "other" &&
      !m.isRead
  ).length;

  const activeStudents = myStudents.filter(
    (student) => student.status === "نشط"
  ).length;

  const stats = [
    {
      key: "students",
      label: S.dashboard.teacherStatMyClassChildren,
      value: myStudents.length,
      icon: Baby,
      color: "#4C8577",
    },
    {
      key: "active",
      label: S.dashboard.teacherStatActiveChildren,
      value: activeStudents,
      icon: ClipboardCheck,
      color: "#6E8FB0",
    },
    {
      key: "unread",
      label: S.dashboard.teacherStatUnreadMessages,
      value: unreadFromParents,
      icon: MessageSquare,
      color: "#C25B4A",
    },
  ];

  return (
    <>
      {/* ============================================= */}
      {/* Welcome Hero */}
      {/* ============================================= */}

      <div
        className="rounded-3xl p-6 md:p-7 mb-6 relative overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, #EAF2EF 0%, #F7F4EA 100%)",
          border: "1px solid #DDE9E4",
        }}
      >
        {/* Decorative circles */}
        <div
          className="absolute -top-10 -left-10 w-32 h-32 rounded-full opacity-40"
          style={{ backgroundColor: "#D8E8E2" }}
        />

        <div
          className="absolute -bottom-16 right-20 w-36 h-36 rounded-full opacity-30"
          style={{ backgroundColor: "#F1DFC0" }}
        />

        <div className="relative flex items-center justify-between gap-6 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-lg">🌷</span>

              <span
                className="text-xs font-semibold"
                style={{ color: "#4C8577" }}
              >
                {S.dashboard.teacherPageBadge}
              </span>
            </div>

            <h2
              className="text-xl md:text-2xl font-bold"
              style={{ color: "#2F3A36" }}
            >
{S.dashboard.teacherWelcome(user?.fullName || user?.username)}
            </h2>

            <p
              className="text-sm mt-2 leading-6"
              style={{ color: "#68736F" }}
            >
              {S.dashboard.teacherGreeting(
                user?.classroom ||
                  S.dashboard.teacherGreetingFallbackClassroom
              )}
            </p>
          </div>

          <div
            className="hidden sm:flex w-16 h-16 rounded-3xl items-center justify-center"
            style={{
              backgroundColor: "#FFFFFF90",
              border: "1px solid #FFFFFF",
            }}
          >
            <span className="text-3xl">🌱</span>
          </div>
        </div>

        {/* Small motivation */}
        <div
          className="relative mt-5 pt-4"
          style={{
            borderTop: "1px solid #DDE9E4",
          }}
        >
          <p
            className="text-xs"
            style={{ color: "#7A8580" }}
          >
            {S.dashboard.teacherMotivationQuote}
          </p>
        </div>
      </div>

      {/* ============================================= */}
      {/* Stats */}
      {/* ============================================= */}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {stats.map((s) => {
          const { key, ...rest } = s;
          return (
            <StatCard
              key={key}
              {...rest}
            />
          );
        })}
      </div>

      {/* ============================================= */}
      {/* Quick Actions */}
      {/* ============================================= */}

      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3
              className="text-sm font-bold"
              style={{ color: "#2F3A36" }}
            >
              {S.dashboard.teacherQuickActionsTitle}
            </h3>

            <p
              className="text-xs mt-1"
              style={{ color: "#A8B0AB" }}
            >
              {S.dashboard.teacherQuickActionsSubtitle}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            onClick={() => onNavigate("attendance")}
            className="group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-1"
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EDE7D9",
            }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "#EAF2EF",
                color: "#4C8577",
              }}
            >
              <ClipboardList size={18} />
            </div>

            <p
              className="text-sm font-bold"
              style={{ color: "#2F3A36" }}
            >
              {S.dashboard.teacherQuickActionAttendance}
            </p>

            <p
              className="text-xs mt-1"
              style={{ color: "#A8B0AB" }}
            >
              {S.dashboard.teacherQuickActionAttendanceHint}
            </p>
          </button>

          <button
            onClick={() => onNavigate("notes")}
            className="group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-1"
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EDE7D9",
            }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "#FCF3DE",
                color: "#B8862F",
              }}
            >
              <StickyNote size={18} />
            </div>

            <p
              className="text-sm font-bold"
              style={{ color: "#2F3A36" }}
            >
              {S.dashboard.teacherQuickActionAddNote}
            </p>

            <p
              className="text-xs mt-1"
              style={{ color: "#A8B0AB" }}
            >
              {S.dashboard.teacherQuickActionAddNoteHint}
            </p>
          </button>

          <button
            onClick={() => onNavigate("messages")}
            className="group rounded-2xl p-4 text-right transition-all duration-200 hover:-translate-y-1"
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EDE7D9",
            }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "#FBEAE7",
                color: "#C25B4A",
              }}
            >
              <MessageSquare size={18} />
            </div>

            <p
              className="text-sm font-bold"
              style={{ color: "#2F3A36" }}
            >
              {S.dashboard.teacherQuickActionParentMessages}
            </p>

            <p
              className="text-xs mt-1"
              style={{ color: "#A8B0AB" }}
            >
              {unreadFromParents > 0
                ? S.dashboard.teacherUnreadMessagesSummary(
                    unreadFromParents
                  )
                : S.dashboard.teacherNoUnreadMessages}
            </p>
          </button>
        </div>
      </div>

      {/* ============================================= */}
      {/* Main Content */}
      {/* ============================================= */}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* My Students */}
        <Card title={S.dashboard.teacherStudentsCardTitle}>
          {myStudents.length === 0 ? (
            <div className="text-center py-8">
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                style={{
                  backgroundColor: "#FCFAF4",
                }}
              >
                <Baby
                  size={22}
                  style={{ color: "#A8B0AB" }}
                />
              </div>

              <p
                className="text-sm mt-3"
                style={{ color: "#A8B0AB" }}
              >
                {S.dashboard.teacherNoStudents}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <p
                  className="text-xs"
                  style={{ color: "#A8B0AB" }}
                >
                  {S.dashboard.teacherStudentsListTitle(user?.classroom)}
                </p>

                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-full"
                  style={{
                    backgroundColor: "#EAF2EF",
                    color: "#4C8577",
                  }}
                >
                  {S.dashboard.teacherActiveCountBadge(activeStudents)}
                </span>
              </div>

              <ul className="space-y-2.5">
                {myStudents.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between text-sm py-2 px-3 rounded-xl transition-colors"
                    style={{
                      backgroundColor: "#FCFAF4",
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center"
                        style={{
                          backgroundColor: "#EAF2EF",
                          color: "#4C8577",
                        }}
                      >
                        <Baby size={15} />
                      </div>

                      <span
                        className="font-medium"
                        style={{ color: "#2F3A36" }}
                      >
                        {c.name}
                      </span>
                    </div>

                    <span
                      className="text-[11px] font-medium px-2.5 py-1 rounded-full"
                      style={{
                        backgroundColor:
                          c.status === "نشط"
                            ? "#4C857720"
                            : "#C25B4A20",

                        color:
                          c.status === "نشط"
                            ? "#4C8577"
                            : "#C25B4A",
                      }}
                    >
                      {c.status}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        {/* Messages */}
        <Card title={S.dashboard.teacherMessagesCardTitle}>
          {incomingMessages.length === 0 ? (
            <div className="text-center py-8">
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                style={{
                  backgroundColor: "#FCFAF4",
                }}
              >
                <MessageSquare
                  size={21}
                  style={{ color: "#A8B0AB" }}
                />
              </div>

              <p
                className="text-sm mt-3"
                style={{ color: "#A8B0AB" }}
              >
                {S.dashboard.teacherNoMessages}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {incomingMessages.map((m) => {
                const child = childrenList.find(
                  (c) => c.id === m.childId
                );

                return (
                  <li
                    key={m.id}
                    className="text-sm py-2"
                    style={{
                      borderBottom:
                        "1px solid #F3EFE3",
                    }}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className="font-semibold"
                        style={{ color: "#2F3A36" }}
                      >
                        {m.fromName} — {child?.name}
                      </span>

                      {!m.read && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: "#C25B4A",
                          }}
                        />
                      )}
                    </div>

                    <p
                      className="truncate"
                      style={{ color: "#4A5551" }}
                    >
                      {m.text}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            onClick={() => onNavigate("messages")}
            className="text-sm font-semibold mt-3"
            style={{ color: "#4C8577" }}
          >
            {S.dashboard.teacherOpenAllMessages}
          </button>
        </Card>
      </div>
    </>
  );
}

// ======================================================
// Dashboard المدير
// ======================================================

function formatActivityTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return formatDateTime(date);
}

function AdminDashboard({ onNavigate }) {
  const { user } = useUser();
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);

  const isSecretary = user?.roleType === "secretary";
  const canViewNotes = !isSecretary;

  const load = useCallback(async (isRefresh) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(false);
    try {
      const [statsData, activityData] = await Promise.all([
        api.get("/dashboard/stats"),
        api.get("/dashboard/activity"),
      ]);
      setStats(statsData);
      setActivity(Array.isArray(activityData) ? activityData : []);
    } catch (err) {
      console.error("Dashboard Fetch Error:", err);
      setError(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const interval = setInterval(() => load(true), 60000);
    return () => clearInterval(interval);
  }, [load]);

  if (loading && !stats) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl p-5 h-[92px]"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
            >
              <div className="h-3 w-24 rounded" style={{ backgroundColor: "#F3EFE3" }} />
              <div className="h-6 w-16 rounded mt-3" style={{ backgroundColor: "#F3EFE3" }} />
            </div>
          ))}
        </div>
        <p className="text-sm" style={{ color: "#A8B0AB" }}>
          {S.dashboard.adminLoading}
        </p>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div
        className="rounded-2xl p-8 text-center"
        style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
      >
        <p className="text-sm mb-4" style={{ color: "#C25B4A" }}>
          {S.dashboard.adminLoadError}
        </p>
        <button
          onClick={() => load(false)}
          className="rounded-xl px-4 py-2 text-sm font-semibold"
          style={{ backgroundColor: "#4C8577", color: "#FBF7EF" }}
        >
          {S.dashboard.adminRetry}
        </button>
      </div>
    );
  }

  if (!stats) return null;

  const statsCards = [
    {
      key: "children",
      label: S.dashboard.adminStatTotalChildren,
      value: stats.children.total,
      icon: Baby,
      color: "#4C8577",
    },
    {
      key: "withoutSection",
      label: S.dashboard.adminStatWithoutSection,
      value: stats.children.withoutSection,
      icon: Users,
      color: "#E8B24D",
    },
    {
      key: "teachers",
      label: S.dashboard.adminStatTeachersCount,
      value: stats.teachers.total,
      icon: GraduationCap,
      color: "#6E8FB0",
    },
    {
      key: "requests",
      label: S.dashboard.adminStatPendingRequests,
      value: stats.registrationRequests.pending,
      icon: ClipboardList,
      color: "#C25B4A",
    },
  ];

  const quickActions = [
    {
      key: "attendance",
      label: S.dashboard.adminQuickActionAttendanceToday,
      icon: ClipboardCheck,
    },
    {
      key: "children",
      label: S.dashboard.adminQuickActionAddChild,
      icon: Baby,
    },
    {
      key: "registration-requests",
      label: S.dashboard.adminQuickActionRequests,
      icon: ClipboardList,
    },
  ];

  if (canViewNotes) {
    quickActions.push({
      key: "notes",
      label: S.dashboard.adminQuickActionAddNote,
      icon: StickyNote,
    });
  }

  const maxClassCount = Math.max(1, ...stats.children.byClass.map((c) => c.count));
  const maxDayTotal = Math.max(1, ...stats.attendanceLast7Days.map((d) => d.total));
  const attendance = stats.attendanceToday;
  const hasAttendance = attendance.total > 0;
  const hasWeek = stats.attendanceLast7Days.some((d) => d.total > 0);

  const attendanceItems = [
    { key: "present", label: S.dashboard.adminAttendancePresent, value: attendance.present, color: "#4C8577" },
    { key: "absent", label: S.dashboard.adminAttendanceAbsent, value: attendance.absent, color: "#C25B4A" },
    { key: "late", label: S.dashboard.adminAttendanceLate, value: attendance.late, color: "#E8B24D" },
    { key: "excused", label: S.dashboard.adminAttendanceExcused, value: attendance.excused, color: "#6E8FB0" },
  ];

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs" style={{ color: "#A8B0AB" }}>
          {S.dashboard.adminLastUpdated(formatActivityTime(stats.generatedAt))}
        </p>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="rounded-xl px-3 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #EDE7D9",
            color: "#4C8577",
            opacity: refreshing ? 0.6 : 1,
          }}
        >
          {refreshing ? S.dashboard.adminRefreshing : `↻ ${S.dashboard.adminRefresh}`}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statsCards.map((s) => {
          const { key, ...rest } = s;
          return <StatCard key={key} {...rest} />;
        })}
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        {quickActions.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => onNavigate(key)}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EDE7D9",
              color: "#4C8577",
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {refreshing && (
        <p className="text-xs mb-3" style={{ color: "#A8B0AB" }}>
          {S.dashboard.adminRefreshing}
        </p>
      )}
      {error && stats && (
        <p className="text-xs mb-3" style={{ color: "#C25B4A" }}>
          {S.dashboard.adminLoadError}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <Card title={S.dashboard.adminAttendanceTodayTitle}>
          {!hasAttendance ? (
            <p className="text-sm" style={{ color: "#A8B0AB" }}>
              {S.dashboard.adminAttendanceEmpty}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                {attendanceItems.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl p-3"
                    style={{ backgroundColor: "#FCFAF4" }}
                  >
                    <p className="text-lg font-bold" style={{ color: item.color }}>
                      {item.value}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: "#7A8580" }}>
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between text-sm">
                <span style={{ color: "#4A5551" }}>{S.dashboard.adminAttendanceRate}</span>
                <span className="font-bold" style={{ color: "#4C8577" }}>
                  {S.dashboard.adminAttendanceRateValue(attendance.rate)}
                </span>
              </div>
            </>
          )}
        </Card>

        <Card title={S.dashboard.adminAttendanceChartTitle}>
          {!hasWeek ? (
            <p className="text-sm" style={{ color: "#A8B0AB" }}>
              {S.dashboard.adminAttendanceChartEmpty}
            </p>
          ) : (
            <div className="flex items-end justify-between gap-2 h-40">
              {stats.attendanceLast7Days.map((day) => (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px]" style={{ color: "#7A8580" }}>
                    {day.total}
                  </span>
                  <div
                    className="w-full rounded-t-lg"
                    style={{
                      height: `${Math.max(4, (day.total / maxDayTotal) * 100)}%`,
                      backgroundColor: "#4C8577",
                      opacity: day.total === 0 ? 0.25 : 1,
                    }}
                  />
                  <span className="text-[10px]" style={{ color: "#A8B0AB" }}>
                    {day.date.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        <Card title={S.dashboard.adminClassDistributionTitle}>
          {stats.children.byClass.length === 0 ? (
            <p className="text-sm" style={{ color: "#A8B0AB" }}>
              {S.dashboard.adminNoClasses}
            </p>
          ) : (
            <div className="space-y-3">
              {stats.children.byClass.map((c) => (
                <div key={c.classID}>
                  <div
                    className="flex justify-between text-xs mb-1"
                    style={{ color: "#4A5551" }}
                  >
                    <span>{c.className || c.classID}</span>
                    <span>{S.dashboard.adminClassCountLabel(c.count)}</span>
                  </div>
                  <div className="w-full h-2 rounded-full" style={{ backgroundColor: "#F3EFE3" }}>
                    <div
                      className="h-2 rounded-full"
                      style={{
                        width: `${Math.min((c.count / maxClassCount) * 100, 100)}%`,
                        backgroundColor: "#4C8577",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={S.dashboard.adminSessionsTitle}>
          <div className="flex items-center justify-between text-sm py-2">
            <span style={{ color: "#4A5551" }}>{S.dashboard.adminSessionsToday}</span>
            <span className="font-bold" style={{ color: "#4C8577" }}>
              {stats.sessions.today}
            </span>
          </div>
          <div
            className="flex items-center justify-between text-sm py-2"
            style={{ borderTop: "1px solid #F3EFE3" }}
          >
            <span style={{ color: "#4A5551" }}>{S.dashboard.adminSessionsUpcoming}</span>
            <span className="font-bold" style={{ color: "#6E8FB0" }}>
              {stats.sessions.upcoming}
            </span>
          </div>
        </Card>

        <Card title={S.dashboard.adminNotesMessagesTitle}>
          <div className="flex items-center justify-between text-sm py-2">
            <span style={{ color: "#4A5551" }}>{S.dashboard.adminNotesCount}</span>
            <span className="font-bold" style={{ color: "#4C8577" }}>
              {stats.notes.total}
            </span>
          </div>
          <div
            className="flex items-center justify-between text-sm py-2"
            style={{ borderTop: "1px solid #F3EFE3" }}
          >
            <span style={{ color: "#4A5551" }}>{S.dashboard.adminMessagesCount}</span>
            <span className="font-bold" style={{ color: "#6E8FB0" }}>
              {stats.messages.total}
            </span>
          </div>
          <div
            className="flex items-center justify-between text-sm py-2"
            style={{ borderTop: "1px solid #F3EFE3" }}
          >
            <span style={{ color: "#4A5551" }}>{S.dashboard.adminUnreadMessagesCount}</span>
            <span className="font-bold" style={{ color: "#C25B4A" }}>
              {stats.messages.unread}
            </span>
          </div>
        </Card>
      </div>

      <Card title={S.dashboard.adminRecentActivityTitle}>
        {activity.length === 0 ? (
          <p className="text-sm" style={{ color: "#A8B0AB" }}>
            {S.dashboard.adminActivityEmpty}
          </p>
        ) : (
          <ul className="space-y-3">
            {activity.map((a, index) => (
              <li
                key={`${a.type}-${a.time}-${index}`}
                className="flex items-center justify-between text-sm py-2"
                style={{ borderBottom: "1px solid #F3EFE3" }}
              >
                <div>
                  <span style={{ color: "#4A5551" }}>{a.text}</span>
                  {a.actor && (
                    <span className="text-xs mr-2" style={{ color: "#A8B0AB" }}>
                      {S.dashboard.adminActivityActor(a.actor)}
                    </span>
                  )}
                </div>
                <span className="text-xs shrink-0 mr-4" style={{ color: "#A8B0AB" }}>
                  {formatActivityTime(a.time)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

// ======================================================
// Dashboard الرئيسي
// ======================================================

export default function Dashboard({
  onNavigate,
  onLogout,
}) {
  const { user } = useUser();

  return (
    <DashboardLayout
      activePage="dashboard"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={S.common.dashboard}
    >
      {user.roleType === "teacher" ? (
        <TeacherDashboard
          onNavigate={onNavigate}
        />
      ) : (
        <AdminDashboard
          onNavigate={onNavigate}
        />
      )}
    </DashboardLayout>
  );
}