import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";

const ChildrenContext = createContext(null);
const ageYears = (birthDate) => {
  if (!birthDate) return "";
  const today = new Date();
  const birth = new Date(`${birthDate}T00:00:00Z`);
  let years = today.getUTCFullYear() - birth.getUTCFullYear();
  if (today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())) years -= 1;
  return Math.max(0, years);
};
const normalize = (child) => ({
  ...child, id: child.personId, PersonID: child.personId,
  F_name: child.firstName || "", S_name: child.secondName || "",
  Th_name: child.thirdName || "", L_name: child.lastName || "",
  birth_date: child.birthDate, classID: child.classId, section_id: child.classId,
  age: ageYears(child.birthDate),
  sectionName: child.classroom, className: child.classroom,
  parentName: child.parent?.name || "", parentPhone: child.parentPhone || "",
  status: child.status === "Inactive" ? "غير نشط" : "نشط",
});

export function ChildrenProvider({ children }) {
  const [childrenList, setChildrenList] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();
  const refreshChildren = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/children");
      setChildrenList(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [showError]);
  useEffect(() => { refreshChildren(); }, [refreshChildren]);

  const save = async (fn, successText) => {
    try {
      const result = await fn();
      await refreshChildren();
      showSuccess(successText);
      return { success: true, data: result };
    } catch (err) {
      showError(err.message);
      return { error: err.message };
    }
  };
  const payload = (form, create = false) => ({
    firstName: form.F_name?.trim(), secondName: form.S_name?.trim(),
    thirdName: form.Th_name?.trim(), lastName: form.L_name?.trim(),
    gender: form.gender, birthDate: form.birth_date,
    ...(create ? {
      nationalId: form.nationalId, guardianId: Number(form.guardianId),
      classId: Number(form.classID), enrollmentDate: new Date().toISOString().slice(0, 10),
      relationType: form.relationType || "أب",
      health: { declaration: form.healthDeclaration || "Unknown", allergies: [], diseases: [], vaccinations: [] },
    } : {}),
  });
  const addChild = (form) => save(() => api.post("/children", payload(form, true)), "تم تسجيل الطفل");
  const updateChild = (id, form) => save(() => api.put(`/children/${id}`, payload(form)), "تم تحديث الطفل");
  const deleteChild = (id) => save(() => api.put(`/children/${id}/status`, { status: "Inactive" }), "تم أرشفة الطفل");
  const addChildNote = (childId, note) => save(() => api.post("/notes", {
    childId, receiverUserId: Number(note.receiverUserId),
    noteText: note.text, noteCategory: note.type || "ملاحظة",
  }), "تم حفظ الملاحظة");

  return <ChildrenContext.Provider value={{
    childrenList, loading, refreshChildren, addChild, updateChild, deleteChild, addChildNote,
  }}>{children}</ChildrenContext.Provider>;
}
export function useChildren() {
  const value = useContext(ChildrenContext);
  if (!value) throw new Error("ChildrenProvider is required");
  return value;
}
