import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";

const SubjectsContext = createContext(null);
const normalize = (row) => ({
  ...row, id: JSON.stringify([row.subjectName, row.level, row.semester]),
  name: row.subjectName, Subject_name: row.subjectName,
  teachersCount: 0, sessionsCount: 0,
});
export function SubjectsProvider({ children }) {
  const [subjectsList, setSubjectsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();
  const fetchSubjects = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/subjects");
      setSubjectsList(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [showError]);
  useEffect(() => { fetchSubjects(); }, [fetchSubjects]);
  const addSubject = async (form) => {
    try {
      const row = await api.post("/subjects", {
        subjectName: form.Subject_name, level: form.level, semester: form.semester,
      });
      await fetchSubjects();
      showSuccess("تم إضافة المادة");
      return normalize(row);
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const updateSubject = async () => {
    const error = "لا يمكن تغيير مفتاح المادة؛ أضف مادة جديدة وأرشف القديمة.";
    showError(error);
    return { error };
  };
  const deleteSubject = async (id) => {
    const subject = subjectsList.find((row) => row.id === id);
    if (!subject) return { error: "المادة غير موجودة" };
    try {
      await api.put("/subjects/status", {
        subjectName: subject.subjectName, level: subject.level,
        semester: subject.semester, status: "Inactive",
      });
      await fetchSubjects();
      showSuccess("تم أرشفة المادة");
      return { success: true };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  return <SubjectsContext.Provider value={{
    subjectsList, loading, fetchSubjects, addSubject, updateSubject, deleteSubject,
  }}>{children}</SubjectsContext.Provider>;
}
export function useSubjects() {
  const value = useContext(SubjectsContext);
  if (!value) throw new Error("SubjectsProvider is required");
  return value;
}
