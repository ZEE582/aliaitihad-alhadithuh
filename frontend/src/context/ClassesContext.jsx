import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";
import { useUser } from "./UserContext";

const ClassesContext = createContext(null);
const normalize = (row) => ({
  ...row, id: row.classId, classID: row.classId, name: row.className,
  section_id: row.classId, SectionName: row.className, className: row.className,
  Level: row.level, Capacity: row.capacity,
});

export function ClassesProvider({ children }) {
  const [classesList, setClassesList] = useState([]);
  const [loading, setLoading] = useState(false);
  const { user } = useUser();
  const { showSuccess, showError } = useToast();

  const refresh = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/classes");
      setClassesList(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [showError]);
  useEffect(() => { refresh(); }, [refresh]);

  const write = async (request, message) => {
    try {
      const data = await request();
      await refresh();
      showSuccess(message);
      return { success: true, data };
    } catch (err) {
      showError(err.message);
      return { error: err.message };
    }
  };
  const payload = (form) => ({
    className: (form.name || form.className || form.SectionName || "").trim(),
    academicYearId: Number(form.academicYearId),
    level: form.level || form.Level,
    capacity: Number(form.capacity || form.Capacity),
  });
  const addClass = (form) => write(() => api.post("/classes", payload(form)), "تم حفظ الصف");
  const updateClass = (id, form) => write(() => api.put(`/classes/${id}`, payload(form)), "تم تحديث الصف");
  const deleteClass = (id) => write(() => api.put(`/classes/${id}/status`, { status: "Inactive" }), "تم أرشفة الصف");
  // A legacy "section" is a Class in the unified schema, never a second object.
  const addSection = addClass;
  const updateSection = updateClass;
  const deleteSection = deleteClass;
  const placeChild = (childId, classId) => write(() =>
    api.post(`/children/${childId}/enrollment`, {
      classId: Number(classId), enrollmentDate: new Date().toISOString().slice(0, 10), transfer: true
    }), "تم توزيع الطفل");

  return <ClassesContext.Provider value={{
    classesList, sectionsList: classesList, loading, refresh,
    addClass, updateClass, deleteClass, addSection, updateSection, deleteSection, placeChild,
    canManage: ["admin", "secretary"].includes(user?.roleType),
  }}>{children}</ClassesContext.Provider>;
}
export function useClasses() {
  const value = useContext(ClassesContext);
  if (!value) throw new Error("ClassesProvider is required");
  return value;
}
