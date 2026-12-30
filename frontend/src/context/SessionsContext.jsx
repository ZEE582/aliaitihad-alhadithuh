import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";

const SessionsContext = createContext(null);
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const clock = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const normalize = (row) => ({
  ...row, id: row.sessionId, SessionID: row.sessionId, day: DAYS[row.weekday],
  date: "", period: `${clock(row.startMinute)} - ${clock(row.endMinute)}`,
  duration: row.endMinute - row.startMinute, subjectName: row.subjectName,
  sectionId: row.classId, sectionName: String(row.classId),
  teacherId: row.teacherId, semester: row.semester, level: row.subjectLevel,
});
export function SessionsProvider({ children }) {
  const [sessionsList, setSessionsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();
  const fetchSessions = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/sessions");
      setSessionsList(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [showError]);
  useEffect(() => { fetchSessions(); }, [fetchSessions]);
  const write = async (request, message) => {
    try {
      const saved = await request();
      await fetchSessions();
      showSuccess(message);
      return saved?.sessionId ? normalize(saved) : { success: true };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const addSession = (form) => write(() => api.post("/sessions", form), "تم جدولة الحصة");
  const updateSession = (id, form) => write(() => api.put(`/sessions/${id}`, form), "تم تعديل الحصة");
  const deleteSession = (id) => write(() => api.put(`/sessions/${id}/status`, { status: "Inactive" }), "تم أرشفة الحصة");
  return <SessionsContext.Provider value={{
    sessionsList, loading, fetchSessions, addSession, updateSession, deleteSession,
  }}>{children}</SessionsContext.Provider>;
}
export function useSessions() {
  const value = useContext(SessionsContext);
  if (!value) throw new Error("SessionsProvider is required");
  return value;
}
