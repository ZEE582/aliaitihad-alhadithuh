import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";
import { useUser } from "./UserContext";

const TeachersContext = createContext(null);
const normalize = (row) => ({
  ...row, PersonID: row.personId,
  name: [row.person?.firstName, row.person?.secondName, row.person?.thirdName, row.person?.lastName].filter(Boolean).join(" "),
  F_name: row.person?.firstName || "", L_name: row.person?.lastName || "",
  phone: row.person?.phone || "", specialty: row.specialization || "",
  qualification: row.qualification || "", joinDate: row.createdAt,
});
export function TeachersProvider({ children }) {
  const [teachersList, setTeachersList] = useState([]);
  const [loading, setLoading] = useState(false);
  const { user } = useUser();
  const { showError, showSuccess } = useToast();
  const refreshTeachers = useCallback(async () => {
    if (user?.roleType !== "admin" || !getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/teachers");
      setTeachersList(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [user?.roleType, showError]);
  useEffect(() => { refreshTeachers(); }, [refreshTeachers]);
  const updateTeacher = async (id, form) => {
    try {
      await api.put(`/teachers/${id}`, {
        qualification: form.qualification, specialization: form.specialization,
      });
      await refreshTeachers();
      showSuccess("تم تحديث ملف المعلمة");
      return { success: true };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const deleteTeacher = async (id) => {
    try {
      await api.put(`/teachers/${id}/status`, { status: "Inactive" });
      await refreshTeachers();
      showSuccess("تم تعطيل ملف المعلمة مع الحفاظ على التاريخ");
      return { success: true };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  return <TeachersContext.Provider value={{
    teachersList, loading, refreshTeachers, updateTeacher, deleteTeacher,
  }}>{children}</TeachersContext.Provider>;
}
export function useTeachers() {
  const value = useContext(TeachersContext);
  if (!value) throw new Error("TeachersProvider is required");
  return value;
}
