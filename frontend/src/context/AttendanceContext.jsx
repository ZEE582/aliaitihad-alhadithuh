import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";
import { useUser } from "./UserContext";
import { formatMonthRange } from "../utils/dates";

const AttendanceContext = createContext(null);
const normalize = (row) => ({
  ...row, id: row.attendanceId, childId: row.childId,
  date: row.attendanceDate,
  status: row.status === "Present" ? "present" : row.isExcused ? "absent_excused" : "absent_unexcused",
  excuse: row.excuse || "",
});
const normalizeTeacher = (row) => ({
  ...row, id: row.attendanceId, teacherId: row.teacherId,
  date: row.attendanceDate,
  status: row.status === "Present" ? "present" : row.isExcused ? "excused" : "absent",
  excuse: row.excuse || "",
});
export function AttendanceProvider({ children }) {
  const [records, setRecords] = useState([]);
  const [teacherRecords, setTeacherRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();
  const { user } = useUser();
  const refresh = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/attendance");
      setRecords(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [showError]);
  const refreshTeachers = useCallback(async () => {
    if (!["admin", "teacher"].includes(user?.roleType) || !getAuthToken()) return;
    try {
      const rows = await api.get("/teacher-attendance");
      setTeacherRecords(Array.isArray(rows) ? rows.map(normalizeTeacher) : []);
    } catch (err) { showError(err.message); }
  }, [user?.roleType, showError]);
  useEffect(() => { refresh(); refreshTeachers(); }, [refresh, refreshTeachers]);

  const saveAttendanceToApi = async (date, attendanceMap) => {
    if (!["admin", "secretary", "teacher"].includes(user?.roleType))
      return { error: "لا تملك صلاحية تسجيل الحضور" };
    const entries = Object.entries(attendanceMap);
    try {
      for (const [childId, entry] of entries) {
        if (entry.status === "late") throw new Error("التأخر غير مدعوم؛ اختر حاضرًا أو غائبًا.");
        const absent = entry.status !== "present";
        await api.post("/attendance", {
          childId: Number(childId), attendanceDate: date,
          status: absent ? "Absent" : "Present",
          isExcused: absent && entry.status === "absent_excused",
          excuse: absent && entry.status === "absent_excused" ? entry.excuse : undefined,
        });
      }
      await refresh();
      showSuccess("تم حفظ سجلات الحضور على الخادم");
      return { success: true };
    } catch (err) { showError(err.message); await refresh(); return { error: err.message }; }
  };
  const recordDailyAttendance = () => []; // No local mutation or fabricated warning; server owns reconciliation.
  const fetchAbsenceDays = useCallback(async (childId, from, to) => {
    const range = from && to ? { from, to } : formatMonthRange();
    try {
      const rows = await api.get(`/attendance/absence-days?childId=${Number(childId)}&from=${range.from}&to=${range.to}`);
      return (Array.isArray(rows) ? rows : []).map((row) => normalize({
        ...row, attendanceId: `${row.childId}-${row.attendanceDate}`
      }));
    } catch (err) { showError(err.message); return []; }
  }, [showError]);
  const fetchAttendanceRange = useCallback(async (from, to) => {
    try {
      const rows = await api.get(`/attendance/range?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      const byDate = new Map();
      for (const row of Array.isArray(rows) ? rows : []) {
        const day = byDate.get(row.attendanceDate) || {
          date: row.attendanceDate, present: 0, absent: 0, excused: 0, total: 0,
        };
        if (row.status === "Present") day.present += 1;
        if (row.status === "Absent") day.absent += 1;
        if (row.status === "Absent" && row.isExcused) day.excused += 1;
        day.total += 1;
        byDate.set(row.attendanceDate, day);
      }
      return { from, to, days: [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)) };
    } catch (err) { showError(err.message); return { from, to, days: [] }; }
  }, [showError]);
  const recordTeacherAttendance = async (teacherId, date, status, excuseText = "") => {
    try {
      if (status === "late") throw new Error("اختر حاضرًا أو غائبًا مع عذر مفصل عند الحاجة.");
      const isExcused = status === "excused" || status === "absent_excused";
      const isAbsent = status !== "present";
      if (isExcused && !excuseText.trim()) throw new Error("يرجى كتابة تفاصيل العذر عند اختيار غياب بعذر.");
      await api.post("/teacher-attendance", {
        teacherId: Number(teacherId), attendanceDate: date,
        status: isAbsent ? "Absent" : "Present",
        isExcused,
        ...(isExcused ? { excuse: excuseText.trim() } : {}),
      });
      await refreshTeachers();
      showSuccess("تم حفظ حضور المعلمة");
      return { success: true };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const getRecordsForChild = (id) => records.filter((r) => Number(r.childId) === Number(id));
  const getAbsenceCount = (id, from, to) => getRecordsForChild(id).filter((r) =>
    r.status.startsWith("absent") && (!from || r.date >= from) && (!to || r.date <= to)).length;
  const getTeacherRecords = (id) => teacherRecords.filter((r) => Number(r.teacherId) === Number(id));
  const getTeacherAttendanceForDate = (date) => teacherRecords.filter((r) => r.date === date);
  const getTeacherAttendance = (id, date) => teacherRecords.find((r) => Number(r.teacherId) === Number(id) && r.date === date);
  return <AttendanceContext.Provider value={{
    records, teacherRecords, loading, recordDailyAttendance, saveAttendanceToApi,
    fetchAttendanceRange, getRecordsForChild, getAbsenceCount, fetchAbsenceDays,
    recordTeacherAttendance, getTeacherRecords, getTeacherAttendanceForDate, getTeacherAttendance,
  }}>{children}</AttendanceContext.Provider>;
}
export function useAttendance() {
  const value = useContext(AttendanceContext);
  if (!value) throw new Error("AttendanceProvider is required");
  return value;
}
