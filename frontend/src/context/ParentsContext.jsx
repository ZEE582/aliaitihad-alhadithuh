import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";
import { useUser } from "./UserContext";

const ParentsContext = createContext(null);
const normalize = (row) => ({
  ...row, id: row.personId, GID: row.personId, name:
    [row.person?.firstName, row.person?.secondName, row.person?.thirdName, row.person?.lastName].filter(Boolean).join(" "),
  phone: row.person?.phone || "", email: row.email || "",
  nationalId: row.person?.nationalId || "", emergencyPhone: row.emergencyPhone || "",
  childrenNames: (row.children || []).map((c) => c.name).join("، "),
  status: row.status === "Inactive" ? "موقوف" : "نشط", raw: row,
});
export function ParentsProvider({ children }) {
  const { user } = useUser();
  const { showError, showSuccess } = useToast();
  const [parentsList, setParentsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const fetchParents = useCallback(async () => {
    if (!getAuthToken() || !["admin", "secretary"].includes(user?.roleType)) return;
    setLoading(true);
    try {
      const rows = await api.get("/parents");
      setParentsList(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [user?.roleType, showError]);
  useEffect(() => { fetchParents(); }, [fetchParents]);
  const addParent = async (form) => {
    try {
      const names = form.name.trim().split(/\s+/);
      const data = await api.post("/parents", {
        firstName: names[0], lastName: names.slice(1).join(" "),
        nationalId: form.nationalId, phone: form.phone, email: form.email,
        emergencyPhone: form.emergencyPhone, identityVerified: true,
      });
      await fetchParents();
      showSuccess("تم ربط ولي الأمر بعد التحقق من الهوية");
      return data;
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const updateParent = async (id, form) => {
    try {
      const names = (form.name || "").trim().split(/\s+/).filter(Boolean);
      const payload = {};
      if (names.length >= 2) {
        payload.firstName = names[0];
        payload.secondName = names.slice(1, -1).join(" ");
        payload.thirdName = "";
        payload.lastName = names[names.length - 1];
      }
      if (form.phone !== undefined) payload.phone = form.phone;
      if (form.emergencyPhone !== undefined && form.emergencyPhone !== "") payload.emergencyPhone = form.emergencyPhone;
      if (form.workPhone !== undefined) payload.workPhone = form.workPhone;
      if (form.job !== undefined) payload.job = form.job;
      if (form.workplace !== undefined) payload.workplace = form.workplace;
      const data = await api.put(`/parents/${id}`, payload);
      await fetchParents();
      showSuccess("تم تحديث بيانات ولي الأمر");
      return { success: true, data };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const linkChild = async (guardianId, childId, relationType, identityVerified) => {
    try {
      const data = await api.post(`/parents/${guardianId}/children`, {
        childId: Number(childId), relationType, identityVerified: !!identityVerified,
      });
      await fetchParents();
      showSuccess("تم ربط الطفل بولي الأمر");
      return { success: true, data };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const unlinkChild = async (guardianId, childId) => {
    try {
      const data = await api.delete(`/parents/${guardianId}/children/${childId}`);
      await fetchParents();
      showSuccess("تم فك ارتباط الطفل بولي الأمر");
      return { success: true, data };
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  // The rebuild preserves guardian history rather than hard-deleting guardians.
  const unsupported = async () => {
    const error = "لا يُحذف ولي الأمر تاريخيًا؛ يمكن فك الارتباط من تفاصيل ولي الأمر طالما بقي للطفل ولي فعال.";
    showError(error);
    return { error };
  };
  return <ParentsContext.Provider value={{
    parentsList, loading, fetchParents, addParent,
    updateParent, linkChild, unlinkChild,
    deleteParent: unsupported, toggleParentStatus: unsupported,
  }}>{children}</ParentsContext.Provider>;
}
export function useParents() {
  const value = useContext(ParentsContext);
  if (!value) throw new Error("ParentsProvider is required");
  return value;
}
