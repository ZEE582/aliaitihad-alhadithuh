import { useState, useMemo, useEffect } from "react";

import {
  Check,
  X as XIcon,
  Save,
  CheckCircle2,
  AlertTriangle,
  Phone,
  FileText,
  ShieldCheck,
  CalendarDays,
  GraduationCap,
  Printer,
  Paperclip,
} from "lucide-react";

import DashboardLayout from "../../layouts/DashboardLayout";

import { strings as S } from "../../constants/strings";
import DatePicker from "../../components/DatePicker";
import AttachmentModal from "../../components/AttachmentModal";
import {
  formatTodayIso,
  formatIsoDate,
  formatLongDate,
  formatClock,
} from "../../utils/dates";

import { useChildren } from "../../context/ChildrenContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useParents } from "../../context/ParentsContext";
import { useTeachers } from "../../context/TeachersContext";
import { useClasses } from "../../context/ClassesContext";
import { useUser } from "../../context/UserContext";

// ======================================================
// حالات حضور الأطفال
// ======================================================

const STATUS_OPTIONS = [
  {
    key: "present",
    label: S.attendance.statusPresent,
    icon: Check,
    color: "#4C8577",
  },
  {
    key: "absent",
    label: S.attendance.statusAbsent,
    icon: XIcon,
    color: "#C25B4A",
  },
];

export default function AttendancePage({
  onNavigate,
  onLogout,
}) {
  const { user } = useUser();

  const { childrenList } = useChildren();

  const { parentsList } = useParents();

  const { teachersList } = useTeachers();
  const { classesList } = useClasses();

  const {
    records,
    recordDailyAttendance,
    saveAttendanceToApi,
    fetchAttendanceRange,
    getAbsenceCount,

    getTeacherAttendance,
  } = useAttendance();

  // ====================================================
  // الصلاحيات
  // ====================================================

  const isParent =
    user?.roleType === "parent";

  const isTeacher =
    user?.roleType === "teacher";

  const isAdmin =
    user?.roleType === "admin";

  const canEditAttendance =
    isAdmin || isTeacher || user?.roleType === "secretary";

  const canManageTeacherAttendance =
    isAdmin;

  // ====================================================
  // الأطفال الذين يستطيع المستخدم رؤيتهم
  // ====================================================

  const visibleChildren = useMemo(
    () => isTeacher
      ? childrenList.filter((child) => classesList.some((c) =>
          c.classId === child.classId && c.teacherId === user?.personId))
      : childrenList,
    [childrenList, classesList, isTeacher, user?.personId]
  );

  // ====================================================
  // الصفوف
  // ====================================================

  const classrooms = useMemo(() => {
    if (isParent || isTeacher) {
      return [];
    }

    return [
      ...new Set(
        visibleChildren.map(
          (child) => child.classroom
        )
      ),
    ];
  }, [
    visibleChildren,
    isParent,
    isTeacher,
  ]);

  const [activeClass, setActiveClass] =
    useState("");

  // ====================================================
  // حالات الأطفال
  // ====================================================

  const [attendance, setAttendance] =
    useState({});

  const [savedMessage, setSavedMessage] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [lastSavedAt, setLastSavedAt] =
    useState(null);

  const [daySavedInfo, setDaySavedInfo] =
    useState(null);

  const [alertChildren, setAlertChildren] =
    useState([]);
  const [attachmentOwner, setAttachmentOwner] = useState(null);

  // ====================================================
  // الصف الافتراضي
  // ====================================================

  const selectedClass =
    activeClass ||
    classrooms[0] ||
    "";

  // ====================================================
  // الأطفال المعروضون
  // ====================================================

  const children = useMemo(() => {
    if (isParent || isTeacher) {
      return visibleChildren;
    }

    return visibleChildren.filter(
      (child) =>
        child.classroom === selectedClass
    );
  }, [
    visibleChildren,
    selectedClass,
    isParent,
    isTeacher,
  ]);

  // ====================================================
  // التاريخ
  // ====================================================

  const [selectedDate, setSelectedDate] = useState(() => formatTodayIso());

  const todayISO = selectedDate;

  const today = formatLongDate(`${selectedDate}T12:00:00`);

  useEffect(() => {
    const next = {};
    let savedRowsCount = 0;
    let latestTs = null;

    children.forEach((child) => {
      const record = records.find(
        (row) => row.childId === child.id && row.date === selectedDate
      );
      if (!record) return;
      savedRowsCount += 1;
      const ts = record.updatedAt || record.createdAt;
      if (ts && (!latestTs || ts > latestTs)) latestTs = ts;
      next[child.id] = {
        status: record.status === "present" ? "present" : "absent",
        isExcused: record.status === "absent_excused",
        excuse: record.excuse || "",
      };
    });

    setAttendance(next);
    setDaySavedInfo(
      savedRowsCount > 0 ? { count: savedRowsCount, at: latestTs } : null
    );
  }, [children, records, selectedDate]);

  // ====================================================
  // السجلات السابقة (نطاق تواريخ)
  // ====================================================

  const todayHebron = useMemo(() => formatTodayIso(), []);

  const defaultFrom = useMemo(() => {
    const d = new Date(`${todayHebron}T12:00:00`);
    d.setDate(d.getDate() - 6);
    return formatIsoDate(d);
  }, [todayHebron]);

  const [historyFrom, setHistoryFrom] = useState(defaultFrom);
  const [historyTo, setHistoryTo] = useState(todayHebron);
  const [historyDays, setHistoryDays] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // ====================================================
  // تحميل السجلات السابقة
  // ====================================================

  const handleLoadHistory = async () => {
    if (!historyFrom || !historyTo || historyFrom > historyTo) {
      setHistoryError(S.attendance.historyInvalidRange);
      setHistoryDays([]);
      return;
    }

    setHistoryError("");
    setHistoryLoading(true);
    try {
      const result = await fetchAttendanceRange(historyFrom, historyTo);
      setHistoryDays(Array.isArray(result?.days) ? result.days : []);
    } finally {
      setHistoryLoading(false);
    }
  };

  // ====================================================
  // فتح يوم من السجلات السابقة
  // ====================================================

  const openHistoryDay = (date) => {
    if (!canEditAttendance) return;
    setSelectedDate(date);
  };

  // ====================================================
  // تغيير حالة طفل
  // ====================================================

  const setStatus = (
    childId,
    status
  ) => {
    if (!canEditAttendance) return;

    setAttendance((prev) => ({
      ...prev,
      [childId]: {
        status,
        isExcused: status === "absent" ? !!prev[childId]?.isExcused : false,
        excuse:
          status === "absent"
            ? prev[childId]?.excuse || ""
            : "",
      },
    }));

    setSavedMessage(false);
  };

  // ====================================================
  // سبب الغياب
  // ====================================================

  const setExcuse = (childId, excuse) => {
    if (!canEditAttendance) return;
    setAttendance((prev) => ({
      ...prev,
      [childId]: {
        ...(prev[childId] || { status: "absent", isExcused: false }),
        excuse,
      },
    }));
  };

  const setIsExcused = (childId, isExcused) => {
    if (!canEditAttendance) return;
    setAttendance((prev) => ({
      ...prev,
      [childId]: {
        ...(prev[childId] || { status: "absent", excuse: "" }),
        isExcused,
      },
    }));
  };

  // ====================================================
  // حفظ حضور الأطفال
  // ====================================================

  const handleSaveAttendance = async () => {
    if (!canEditAttendance || saving) return;

    const attendanceMap = {};

    children.forEach((child) => {
      const data =
        attendance[child.id] || {
          status: "present",
          excuse: "",
        };

      let finalStatus = "present";

      if (data.status === "absent") {
        finalStatus = data.isExcused
          ? "absent_excused"
          : "absent_unexcused";
      }

      attendanceMap[child.id] = {
        status: finalStatus,
        excuse: data.excuse || "",
      };
    });

    const newAlerts =
      recordDailyAttendance(
        todayISO,
        attendanceMap
      );

    setSaving(true);
    let saveResult;
    try {
      saveResult = await saveAttendanceToApi(
        todayISO,
        attendanceMap
      );
    } finally {
      setSaving(false);
    }

    if (saveResult?.error) {
      setSavedMessage(false);
      return;
    }

    setLastSavedAt(new Date());

    // -----------------------------------------------
    // بناء التنبيهات
    // -----------------------------------------------

    const alerts = newAlerts
      .map((item) => {
        const child =
          childrenList.find(
            (c) =>
              c.id === item.childId
          );

        if (!child) return null;

        const parent =
          parentsList.find(
            (p) =>
               p.name === child.parent?.name
          );

        return {
          childId: child.id,
          childName: child.name,
          absenceCount:
            item.absenceCount,

          parentName:
            parent?.name ||
             child.parent?.name ||
            S.attendance.parentRoleFallback,

          parentPhone:
            parent?.phone ||
            child.parentPhone ||
            "",
        };
      })
      .filter(Boolean);

    setAlertChildren(alerts);

    setSavedMessage(true);

    setTimeout(() => {
      setSavedMessage(false);
    }, 3000);
  };

  // ====================================================
  // الغياب اليوم
  // ====================================================

  const todayAbsences = children.filter(
    (child) => {
      const record = records.find(
        (r) =>
          r.childId === child.id &&
          r.date === todayISO
      );

      return (
        record?.status ===
          "absent_excused" ||
        record?.status ===
          "absent_unexcused"
      );
    }
  ).length;

  // ====================================================
  // إذا لا يوجد أطفال
  // ====================================================

  if (children.length === 0) {
    return (
      <DashboardLayout
        activePage="attendance"
        onNavigate={onNavigate}
        onLogout={onLogout}
        pageTitle={S.attendance.emptyChildrenTitle}
      >
        <div
          className="rounded-2xl bg-white p-10 text-center"
          style={{
            border:
              "1px solid #EDE7D9",
          }}
        >
          <CalendarDays
            size={34}
            className="mx-auto mb-3"
            style={{
              color: "#A8B0AB",
            }}
          />

          <p
            className="text-sm"
            style={{
              color: "#A8B0AB",
            }}
          >
            {S.attendance.emptyChildrenMessage}
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      activePage="attendance"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={
        isParent
          ? S.attendance.pageTitleParent
          : S.attendance.pageTitleDefault
      }
    >
      {/* ==================================================
          رأس الصفحة
      ================================================== */}

      <div className="flex items-center justify-between gap-4 flex-wrap mb-5">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays
              size={18}
              style={{
                color: "#4C8577",
              }}
            />

            <p
              className="text-sm font-semibold"
              style={{
                color: "#2F3A36",
              }}
            >
              {today}
            </p>
          </div>

          <label
            className="flex items-center gap-2 text-xs mt-2"
            style={{ color: "#7A8580" }}
          >
            {S.attendance.dateLabel}
            <DatePicker
              value={selectedDate}
              onChange={setSelectedDate}
              max={formatTodayIso()}
              className="w-40"
            />
          </label>

          <p
            className="text-xs mt-1"
            style={{
              color: "#A8B0AB",
            }}
          >
            {isParent
              ? S.attendance.headerSubtitleParent
              : isTeacher
              ? S.attendance.headerSubtitleTeacher(
                  children[0]?.sectionName ||
                    children[0]?.classroom ||
                    S.attendance.teacherRoleFallback
                )
              : S.attendance.headerSubtitleAdmin}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="no-print rounded-xl px-4 py-2.5 flex items-center gap-2 text-sm font-semibold shrink-0"
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #4C8577",
              color: "#4C8577",
            }}
          >
            <Printer size={16} />
            {S.reports.printButton}
          </button>

          <div
            className="rounded-xl px-4 py-2.5 flex items-center gap-2"
            style={{
              backgroundColor: "#FFFFFF",
              border:
                "1px solid #EDE7D9",
            }}
          >
            <span
              className="text-sm font-bold"
              style={{
                color: "#C25B4A",
              }}
            >
              {todayAbsences}
            </span>

            <span
              className="text-xs"
              style={{
                color: "#7A8580",
              }}
            >
{S.attendance.todayAbsenceCountLabel}
            </span>
          </div>
        </div>
      </div>

      {/* ==================================================
          حضور المعلمة
      ================================================== */}

      {!isParent && (
        <div
          className="rounded-2xl p-5 mb-5"
          style={{
            backgroundColor: "#FFFFFF",
            border:
              "1px solid #EDE7D9",
          }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor:
                    "#EAF2EF",
                  color: "#4C8577",
                }}
              >
                <GraduationCap
                  size={21}
                />
              </div>

              <div>
                <h3
                  className="text-sm font-bold"
                  style={{
                    color: "#2F3A36",
                  }}
                >
                  {S.attendance.teacherSectionTitle}
                </h3>

                <p
                  className="text-xs mt-1"
                  style={{
                    color: "#A8B0AB",
                  }}
                >
                  {S.attendance.teacherSectionSubtitle}
                </p>
              </div>
            </div>

            {isTeacher && (
              <span
                className="text-xs px-3 py-1.5 rounded-full font-medium"
                style={{
                  backgroundColor:
                    "#FCFAF4",
                  color: "#7A8580",
                }}
              >
                {user?.fullName || user?.username}
              </span>
            )}
          </div>

          {/* ==========================================
              المدير والسكرتيرة يشوفوا حالة المعلمات
          ========================================== */}

          {canManageTeacherAttendance && (
            <div className="mt-5">
              {teachersList.length === 0 ? (
                <p
                  className="text-xs"
                  style={{
                    color: "#A8B0AB",
                  }}
                >
                  {S.attendance.noTeachersRegistered}
                </p>
              ) : (
                <div className="space-y-2">
                  {teachersList.map(
                    (teacher) => {
                      const record =
                        getTeacherAttendance(
                          teacher.PersonID ?? teacher.id,
                          todayISO
                        );

                      return (
                        <div
                          key={
                            teacher.PersonID ??
                            teacher.id ??
                            teacher.name
                          }
                          className="flex items-center justify-between gap-3 p-3 rounded-xl"
                          style={{
                            backgroundColor:
                              "#FCFAF4",
                          }}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center"
                              style={{
                                backgroundColor:
                                  "#EAF2EF",
                                color:
                                  "#4C8577",
                              }}
                            >
                              <GraduationCap
                                size={15}
                              />
                            </div>

                            <div>
                              <p
                                className="text-sm font-semibold"
                                style={{
                                  color:
                                    "#2F3A36",
                                }}
                              >
                                {
                                  teacher.name
                                }
                              </p>

                              <p
                                className="text-[11px]"
                                style={{
                                  color:
                                    "#A8B0AB",
                                }}
                              >
                                {teacher.classroom ||
                                  S.attendance.teacherRoleFallback}
                              </p>
                            </div>
                          </div>

                          <span
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
                            style={{
                              backgroundColor:
                                !record
                                  ? "#F3EFE3"
                                  : record.status ===
                                    "present"
                                  ? "#EAF2EF"
                                  : record.status ===
                                    "late"
                                  ? "#FFF7E6"
                                  : "#FBEAE7",

                              color:
                                !record
                                  ? "#A8B0AB"
                                  : record.status ===
                                    "present"
                                  ? "#4C8577"
                                  : record.status ===
                                    "late"
                                  ? "#B27A19"
                                  : "#C25B4A",
                            }}
                          >
                            {!record
                              ? S.attendance.teacherStatusNotRecorded
                              : record.status ===
                                "present"
                              ? S.attendance.teacherStatusPresent
                              : record.status ===
                                "late"
                              ? S.attendance.teacherStatusLate
                              : S.attendance.teacherStatusAbsent}
                          </span>
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================
          رسالة ولي الأمر
      ================================================== */}

      {isParent && (
        <div
          className="rounded-2xl p-4 mb-5 flex items-start gap-3"
          style={{
            backgroundColor: "#EEF6F3",
            border:
              "1px solid #D5E8E2",
          }}
        >
          <ShieldCheck
            size={20}
            style={{
              color: "#4C8577",
              marginTop: 2,
            }}
          />

          <div>
            <p
              className="text-sm font-semibold"
              style={{
                color: "#2F3A36",
              }}
            >
              {S.attendance.parentNoticeTitle}
            </p>

            <p
              className="text-xs mt-1"
              style={{
                color: "#7A8580",
              }}
            >
              {S.attendance.parentNoticeBody}
            </p>
          </div>
        </div>
      )}

      {/* ==================================================
          تنبيه الغياب المتكرر
      ================================================== */}

      {alertChildren.length > 0 && (
        <div
          className="rounded-2xl p-5 mb-5"
          style={{
            backgroundColor: "#FBEAE7",
            border:
              "1px solid #E8B9AF",
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor:
                  "#C25B4A20",
              }}
            >
              <AlertTriangle
                size={20}
                style={{
                  color: "#C25B4A",
                }}
              />
            </div>

            <div className="flex-1">
              <h3
                className="text-sm font-bold"
                style={{
                  color: "#C25B4A",
                }}
              >
                {S.attendance.alertTitle}
              </h3>

              <p
                className="text-xs mt-1"
                style={{
                  color: "#7A8580",
                }}
              >
                {S.attendance.alertBody}
              </p>

              <div className="space-y-3 mt-4">
                {alertChildren.map(
                  (child) => (
                    <div
                      key={child.childId}
                      className="rounded-xl p-4"
                      style={{
                        backgroundColor:
                          "#FFFFFF",
                        border:
                          "1px solid #E8B9AF",
                      }}
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                          <p
                            className="text-sm font-bold"
                            style={{
                              color:
                                "#2F3A36",
                            }}
                          >
                            {
                              child.childName
                            }
                          </p>

                          <p
                            className="text-xs mt-1"
                            style={{
                              color:
                                "#C25B4A",
                            }}
                          >
                            {S.attendance.alertAbsenceCount(
                              child.absenceCount
                            )}
                          </p>
                        </div>

                        {child.parentPhone && (
                          <a
                            href={`tel:${child.parentPhone}`}
                            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
                            style={{
                              backgroundColor:
                                "#C25B4A",
                            }}
                          >
                            <Phone
                              size={15}
                            />
                            {S.attendance.alertContactBtn}
                          </a>
                        )}
                      </div>

                      <div
                        className="mt-3 pt-3"
                        style={{
                          borderTop:
                            "1px solid #F3EFE3",
                        }}
                      >
                        <p
                          className="text-xs"
                          style={{
                            color:
                              "#7A8580",
                          }}
                        >
                          {S.attendance.alertParentLabel}{" "}
                          <strong
                            style={{
                              color:
                                "#2F3A36",
                            }}
                          >
                            {
                              child.parentName
                            }
                          </strong>
                        </p>
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================
          اختيار الصف للمدير
      ================================================== */}

      {!isParent &&
        !isTeacher &&
        classrooms.length > 0 && (
          <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
            <div className="flex gap-2 flex-wrap">
              {classrooms.map(
                (classroom) => (
                  <button
                    key={classroom}
                    onClick={() =>
                      setActiveClass(
                        classroom
                      )
                    }
                    className="px-4 py-2 rounded-xl text-sm font-medium"
                    style={{
                      backgroundColor:
                        selectedClass ===
                        classroom
                          ? "#4C8577"
                          : "#FFFFFF",

                      color:
                        selectedClass ===
                        classroom
                          ? "#FBF7EF"
                          : "#4A5551",

                      border:
                        "1px solid #EDE7D9",
                    }}
                  >
                    {classroom}
                  </button>
                )
              )}
            </div>
          </div>
        )}

      {/* ==================================================
          زر حفظ حضور الأطفال
      ================================================== */}

      {canEditAttendance && (
        <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
          <div>
            {daySavedInfo && (
              <span
                className="flex items-center gap-1.5 text-sm font-medium"
                style={{ color: "#4C8577" }}
              >
                <CheckCircle2 size={16} />
                {S.attendance.dayRecordedMessage(
                  daySavedInfo.count,
                  daySavedInfo.at ? formatClock(daySavedInfo.at) : null
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {savedMessage && (
              <span
                className="flex items-center gap-1.5 text-sm font-medium"
                style={{
                  color: "#4C8577",
                }}
              >
                <CheckCircle2
                  size={16}
                />
                {S.attendance.childrenSavedMessage}

                {lastSavedAt && (
                  <span style={{ color: "#7A8580" }}>
                    ({formatClock(lastSavedAt)})
                  </span>
                )}
              </span>
            )}

            <button
              onClick={handleSaveAttendance}
              disabled={saving}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                backgroundColor: "#4C8577",
              }}
            >
              <Save size={16} />
              {saving
                ? S.attendance.savingBtn
                : S.attendance.saveChildrenAttendanceBtn}
            </button>
          </div>
        </div>
      )}

      {/* ==================================================
          قائمة الأطفال
      ================================================== */}

      <div
        className="rounded-2xl overflow-hidden"
        style={{
          backgroundColor: "#FFFFFF",
          border:
            "1px solid #EDE7D9",
        }}
      >
        {children.map(
          (child, index) => {
            const current =
              attendance[child.id]
                ?.status || "present";

            const excuse =
              attendance[child.id]
                ?.excuse || "";

            const absenceCount =
              getAbsenceCount(child.id);

            const latestRecord =
              records
                .filter(
                  (record) =>
                    record.childId ===
                    child.id
                )
                .sort((a, b) =>
                  b.date.localeCompare(
                    a.date
                  )
                )[0];

            const dateRecord =
              records.find(
                (record) =>
                  record.childId ===
                    child.id &&
                  record.date ===
                    selectedDate
              );

            const effectiveRecord = dateRecord;

            const renderRecordChip = (record, fallbackText) => {
              if (!record) {
                return (
                  <span className="text-[11px]" style={{ color: "#A8B0AB" }}>
                    {fallbackText}
                  </span>
                );
              }
              return (
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-lg"
                  style={{
                    backgroundColor:
                      record.status === "present"
                        ? "#EEF6F3"
                        : record.status === "late"
                        ? "#FFF7E6"
                        : "#FBEAE7",
                    color:
                      record.status === "present"
                        ? "#4C8577"
                        : record.status === "late"
                        ? "#B27A19"
                        : "#C25B4A",
                  }}
                >
                  {record.status === "present"
                    ? S.attendance.latestStatusPresent
                    : record.status === "late"
                    ? S.attendance.latestStatusLate
                    : record.status === "absent_excused"
                    ? S.attendance.latestStatusExcused
                    : S.attendance.latestStatusUnexcused}
                </span>
              );
            };

            return (
              <div
                key={child.id}
                className="px-5 py-4"
                style={{
                  borderBottom:
                    index <
                    children.length - 1
                      ? "1px solid #F3EFE3"
                      : "none",
                }}
              >
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center font-bold"
                      style={{
                        backgroundColor:
                          "#EEF6F3",
                        color:
                          "#4C8577",
                      }}
                    >
                      {child.name.charAt(
                        0
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="text-sm font-bold"
                          style={{
                            color:
                              "#2F3A36",
                          }}
                        >
                          {child.name}
                        </span>

                        {absenceCount >
                          0 && (
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                absenceCount >
                                3
                                  ? "#FBEAE7"
                                  : "#FCFAF4",

                              color:
                                absenceCount >
                                3
                                  ? "#C25B4A"
                                  : "#7A8580",
                            }}
                          >
                            {S.attendance.absenceBadge(
                              absenceCount
                            )}
                          </span>
                        )}
                      </div>

                      <p
                        className="text-[11px] mt-1"
                        style={{
                          color:
                            "#A8B0AB",
                        }}
                      >
                        {isParent
                          ? child.classroom
                          : S.attendance.lastRecordLabel(
                              latestRecord?.date
                            )}
                      </p>
                    </div>
                  </div>

                  {/* ==================================
                      ولي الأمر / السكرتير - قراءة فقط
                  ================================== */}

                  {!canEditAttendance ? (
                    isAdmin ? (
                      <div className="flex flex-wrap items-center gap-3">
                        {renderRecordChip(effectiveRecord, S.attendance.recordNotSet)}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        {dateRecord ? (
                          <span
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
                            style={{
                              backgroundColor:
                                dateRecord.status ===
                                "present"
                                  ? "#EEF6F3"
                                  : dateRecord.status ===
                                    "late"
                                  ? "#FFF7E6"
                                  : "#FBEAE7",

                              color:
                                dateRecord.status ===
                                "present"
                                  ? "#4C8577"
                                  : dateRecord.status ===
                                    "late"
                                  ? "#B27A19"
                                  : "#C25B4A",
                            }}
                          >
                            {dateRecord.status ===
                            "present"
                              ? S.attendance.latestStatusPresent
                              : dateRecord.status ===
                                "late"
                              ? S.attendance.latestStatusLate
                              : dateRecord.status ===
                                "absent_excused"
                              ? S.attendance.latestStatusExcused
                              : S.attendance.latestStatusUnexcused}
                          </span>
                        ) : (
                          <span
                            className="text-xs"
                            style={{
                              color:
                                "#A8B0AB",
                            }}
                          >
                            {S.attendance.noRecordMessage}
                          </span>
                        )}
                      </div>
                    )
                  ) : (
                    /* ==================================
                       المعلمة / المدير
                    ================================== */

                    <div className="flex items-center gap-2">
                      {STATUS_OPTIONS.map(
                        ({
                          key,
                          label,
                          icon: Icon,
                          color,
                        }) => {
                          const isActive =
                            current ===
                            key;

                          return (
                            <button
                              key={key}
                              onClick={() =>
                                setStatus(
                                  child.id,
                                  key
                                )
                              }
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition"
                              style={{
                                backgroundColor:
                                  isActive
                                    ? `${color}20`
                                    : "transparent",

                                color:
                                  isActive
                                    ? color
                                    : "#A8B0AB",

                                border: `1px solid ${
                                  isActive
                                    ? color
                                    : "#EDE7D9"
                                }`,
                              }}
                            >
                              <Icon
                                size={13}
                              />

                              {label}
                            </button>
                          );
                        }
                      )}
                    </div>
                  )}
                </div>

                {/* ====================================
                    سبب الغياب
                ==================================== */}

                {!isParent &&
                  current ===
                    "absent" && (
                    <div className="mt-3 space-y-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: "#4A5551" }}>
                        <input
                          type="checkbox"
                          checked={!!attendance[child.id]?.isExcused}
                          onChange={(e) => setIsExcused(child.id, e.target.checked)}
                        />
                        <span>غياب بعذر (تفاصيل العذر إلزامية)</span>
                      </label>
                      <div className="flex items-center gap-2 mb-1.5">
                        <FileText
                          size={14}
                          style={{
                            color:
                              "#A8B0AB",
                          }}
                        />

                        <label
                          className="text-xs font-medium"
                          style={{
                            color:
                              "#7A8580",
                          }}
                        >
                          {S.attendance.excuseLabel}
                        </label>
                      </div>

                      <input
                        type="text"
                        value={excuse}
                        onChange={(e) =>
                          setExcuse(
                            child.id,
                            e.target.value
                          )
                        }
                        placeholder={S.attendance.excusePlaceholder}
                        className="w-full rounded-xl py-2.5 px-3 text-xs outline-none"
                        style={{
                          border:
                            "1px solid #E2DCCC",
                          backgroundColor:
                            "#FCFAF4",
                          color:
                            "#2F3A36",
                        }}
                      />

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p
                          className="text-[11px]"
                          style={{ color: "#A8B0AB" }}
                        >
                          {attendance[child.id]?.isExcused ? "تفاصيل العذر إلزامية لحفظ الغياب المعذور." : S.attendance.excuseHint}
                        </p>
                        {dateRecord && (
                          <button
                            type="button"
                            onClick={() => setAttachmentOwner({
                              childId: child.id,
                              attendanceDate: selectedDate,
                              canUpload: isAdmin || user?.roleType === "secretary" || dateRecord.recordedByUserId === user?.userId,
                            })}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium"
                            style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
                          >
                            <Paperclip size={13} />
                            مرفقات العذر
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                {isParent && dateRecord && dateRecord.status !== "present" && (
                  <div className="mt-2 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => setAttachmentOwner({
                        childId: child.id,
                        attendanceDate: selectedDate,
                        canUpload: false,
                      })}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium"
                      style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
                    >
                      <Paperclip size={13} />
                      عرض مرفقات العذر
                    </button>
                  </div>
                )}
              </div>
            );
          }
        )}
      </div>

      {/* ==================================================
          السجلات السابقة
      ================================================== */}

      <div
        className="rounded-2xl p-5 mt-6"
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid #EDE7D9",
        }}
      >
        <div className="mb-4">
          <h3
            className="text-base font-bold"
            style={{ color: "#2F3A36" }}
          >
            {S.attendance.historyTitle}
          </h3>
          <p
            className="text-xs mt-1"
            style={{ color: "#7A8580" }}
          >
            {isParent ? "استعرض سجلات حضور أطفالك السابقة دون إمكانية تعديلها." : S.attendance.historySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              className="block text-xs mb-1.5"
              style={{ color: "#4A5551" }}
            >
              {S.attendance.historyFromLabel}
            </label>
            <DatePicker
              value={historyFrom}
              onChange={setHistoryFrom}
              max={todayHebron}
              className="w-40"
            />
          </div>

          <div>
            <label
              className="block text-xs mb-1.5"
              style={{ color: "#4A5551" }}
            >
              {S.attendance.historyToLabel}
            </label>
            <DatePicker
              value={historyTo}
              onChange={setHistoryTo}
              max={todayHebron}
              className="w-40"
            />
          </div>

          <button
            type="button"
            onClick={handleLoadHistory}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
            style={{ backgroundColor: "#4C8577" }}
          >
            {S.attendance.historyLoadBtn}
          </button>
        </div>

        {historyError && (
          <p
            className="text-xs mt-3"
            style={{ color: "#C25B4A" }}
          >
            {historyError}
          </p>
        )}

        {historyLoading && (
          <p
            className="text-sm mt-4"
            style={{ color: "#7A8580" }}
          >
            {S.attendance.historyLoading}
          </p>
        )}

        {!historyLoading &&
          !historyError &&
          historyDays.length === 0 && (
            <p
              className="text-sm mt-4"
              style={{ color: "#7A8580" }}
            >
              {S.attendance.historyEmpty}
            </p>
          )}

        {!historyLoading && historyDays.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            {historyDays.map((day) => {
              return (
                <div
                  key={day.date}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
                  style={{
                    backgroundColor: "#FCFAF4",
                    border: "1px solid #F3EFE3",
                  }}
                >
                  <div className="flex flex-col">
                    <span
                      className="text-sm font-semibold"
                      style={{ color: "#2F3A36" }}
                    >
                      {day.date}
                    </span>
                    <span
                      className="text-[11px] mt-0.5"
                      style={{ color: "#7A8580" }}
                    >
                      سجلات الحضور المحفوظة
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className="rounded-lg px-2 py-1 font-medium"
                      style={{
                        backgroundColor: "#EAF2EF",
                        color: "#4C8577",
                      }}
                    >
                      {S.attendance.historyPresentLabel}: {day.present}
                    </span>
                    <span
                      className="rounded-lg px-2 py-1 font-medium"
                      style={{
                        backgroundColor: "#F7E9E6",
                        color: "#C25B4A",
                      }}
                    >
                      {S.attendance.historyAbsentLabel}: {day.absent}
                    </span>
                    <span
                      className="rounded-lg px-2 py-1 font-medium"
                      style={{
                        backgroundColor: "#F0EEF7",
                        color: "#6B5CA5",
                      }}
                    >
                      {S.attendance.historyExcusedLabel}: {day.excused}
                    </span>
                    <span
                      className="rounded-lg px-2 py-1 font-medium"
                      style={{
                        backgroundColor: "#EDE7D9",
                        color: "#4A5551",
                      }}
                    >
                      {S.attendance.historyTotalLabel}: {day.total}
                    </span>
                  </div>

                  {canEditAttendance ? (
                    <button
                      type="button"
                      onClick={() => openHistoryDay(day.date)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: "#EAF2EF",
                        color: "#4C8577",
                      }}
                    >
                      {S.attendance.historyOpenBtn}
                    </button>
                  ) : (
                    <span
                      className="text-[11px]"
                      style={{ color: "#A8B0AB" }}
                    >
                      {S.attendance.historyReadOnlyHint}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {attachmentOwner && (
        <AttachmentModal
          owner={attachmentOwner}
          title="مرفقات عذر الغياب"
          onClose={() => setAttachmentOwner(null)}
        />
      )}
    </DashboardLayout>
  );
}
