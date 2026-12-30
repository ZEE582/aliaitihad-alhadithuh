import { useEffect, useState } from "react";
import { Plus, RotateCcw, Search, Trash2, Shield, UserCheck } from "lucide-react";

import DashboardLayout from "../../layouts/DashboardLayout";
import ConfirmModal from "../../components/ConfirmModal";
import TempPasswordModal from "../../components/TempPasswordModal";
import { useToast } from "../../context/ToastContext";
import { useUser } from "../../context/UserContext";
import { strings as S } from "../../constants/strings";
import { api } from "../../services/api";

const ROLE_LABELS = {
  teacher: S.users.roleTeacher,
  secretary: S.users.roleSecretary,
  parent: S.users.roleParent,
  admin: S.users.roleAdmin,
};

const DELETE_ERROR_MESSAGES = {
  self_disable: S.users.deleteSelfError,
  last_admin: S.users.deleteAdminError,
  forbidden: S.users.deleteForbiddenError,
  self_roles: "اطلب من مدير آخر تعديل أدوار حسابك.",
  teacher_required: "يجب توفر ملف معلمة نشط قبل منح دور معلمة.",
  guardian_required: "يجب توفر ملف ولي أمر نشط قبل منح دور ولي أمر.",
};

// ======================================================
// Add User Modal
// ======================================================

function AddUserModal({ isOpen, onClose, onCreated }) {
  const { showError } = useToast();
  const [form, setForm] = useState({
    fullName: "",
    nationalId: "",
    phone: "",
    email: "",
    qualification: "",
    emergencyPhone: "",
    personId: "",
    roles: ["teacher"],
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setForm({
        fullName: "",
        nationalId: "",
        phone: "",
        email: "",
        qualification: "",
        emergencyPhone: "",
        personId: "",
        roles: ["teacher"],
      });
      setError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();

    const useExistingPerson = !!form.personId.trim();
    if (
      (!useExistingPerson && (!form.fullName.trim() || !form.nationalId.trim() || !form.phone.trim())) ||
      !form.email.trim() ||
      form.roles.length === 0 ||
      (form.roles.includes("teacher") && !form.qualification.trim()) ||
      (form.roles.includes("parent") && !form.emergencyPhone.trim())
    ) {
      setError("يرجى تعبئة جميع الحقول المطلوبة واختيار دور واحد على الأقل.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        username: form.email.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        roles: form.roles,
        ...(form.roles.includes("teacher") ? { qualification: form.qualification.trim() } : {}),
        ...(form.roles.includes("parent") ? { emergencyPhone: form.emergencyPhone.trim() } : {}),
      };
      if (useExistingPerson) {
        payload.personId = Number(form.personId.trim());
      } else {
        const names = form.fullName.trim().split(/\s+/);
        if (names.length < 2) throw new Error("يرجى كتابة الاسم الأول واسم العائلة.");
        payload.firstName = names[0];
        payload.lastName = names[names.length - 1];
        payload.secondName = names.slice(1, -1).join(" ");
        payload.nationalId = form.nationalId.trim();
        payload.phone = form.phone.trim();
      }
      const data = await api.post("/users", payload);
      onCreated(data);
      onClose();
    } catch (err) {
      showError(err.message || S.users.addFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto animate-in">
        <button
          onClick={onClose}
          className="absolute top-3 left-3 text-gray-400 hover:text-gray-600 transition-colors text-xl leading-none"
          aria-label={S.common.close}
        >
          ×
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ backgroundColor: "#4C8577" }}>
            <Plus size={20} style={{ color: "#FBF7EF" }} />
          </div>
          <div>
            <h3 className="text-lg font-bold" style={{ color: "#2F3A36" }}>
              {S.users.addModalTitle}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "#7A8580" }}>
              {S.users.addModalSubtitle}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-medium mb-1.5 block">البريد الإلكتروني واسم الدخول *</label>
            <input type="email" required value={form.email} onChange={(e) => handleChange("email", e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }} />
          </div>
          {form.roles.includes("teacher") && <div>
            <label className="text-xs font-medium mb-1.5 block">المؤهل العلمي للمعلمة *</label>
            <input required value={form.qualification} onChange={(e) => handleChange("qualification", e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }} />
          </div>}
          {form.roles.includes("parent") && <div>
            <label className="text-xs font-medium mb-1.5 block">هاتف طوارئ ولي الأمر *</label>
            <input required value={form.emergencyPhone} onChange={(e) => handleChange("emergencyPhone", e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }} />
          </div>}
          <div>
            <label className="text-xs font-medium mb-1.5 block">رقم شخص موجود (اختياري لإعادة استخدام Person)</label>
            <input type="number" value={form.personId} onChange={(e) => handleChange("personId", e.target.value)}
              placeholder="اتركه فارغًا لإنشاء شخص جديد"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4A5551" }}>
              {S.users.labelFullName} *
            </label>
            <input
              value={form.fullName}
              onChange={(e) => handleChange("fullName", e.target.value)}
              placeholder={S.users.fullNamePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none"
              style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9", color: "#2F3A36" }}
            />
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4A5551" }}>
              {S.users.labelNationalId} *
            </label>
            <input
              value={form.nationalId}
              onChange={(e) => handleChange("nationalId", e.target.value)}
              placeholder={S.users.nationalIdPlaceholder}
              inputMode="numeric"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none"
              style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9", color: "#2F3A36" }}
            />
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "#4A5551" }}>
              {S.users.labelPhone} *
            </label>
            <input
              value={form.phone}
              onChange={(e) => handleChange("phone", e.target.value)}
              placeholder={S.users.phonePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none"
              style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9", color: "#2F3A36" }}
            />
          </div>

          <div>
            <p className="text-xs font-medium mb-1.5" style={{ color: "#4A5551" }}>
              {S.users.labelRole} * (يمكن اختيار أكثر من دور)
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-xl p-3" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }}>
              {["admin", "secretary", "teacher", "parent"].map((role) => {
                const checked = form.roles.includes(role);
                return (
                  <label key={role} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        handleChange("roles", e.target.checked ? [...form.roles, role] : form.roles.filter((r) => r !== role))
                      }
                    />
                    <span>{ROLE_LABELS[role] || role}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <p className="text-xs leading-relaxed" style={{ color: "#7A8580" }}>
            {S.users.parentsNote}
          </p>

          {error && (
            <p className="text-xs" style={{ color: "#C25B4A" }}>
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors focus:outline-none"
            >
              {S.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2.5 text-white rounded-lg text-sm font-medium transition-colors focus:outline-none"
              style={{ backgroundColor: "#4C8577" }}
            >
              {saving ? S.common.save : S.users.saveButton}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ======================================================
// Admin Users Page
// ======================================================

export default function AdminUsersPage({ onNavigate, onLogout }) {
  const { showSuccess, showError } = useToast();
  const { user } = useUser();

  const currentRole = user?.roleType;
  const isSecretary = currentRole === "secretary";

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [rolesTarget, setRolesTarget] = useState(null);
  const [editingRoles, setEditingRoles] = useState([]);
  const [tempCreds, setTempCreds] = useState(null);

  const fetchUsers = async () => {
    try {
      const data = await api.get("/users");
      if (Array.isArray(data)) setUsers(data);
    } catch (err) {
      showError(err.message || S.users.fetchFailed);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreated = (data) => {
    showSuccess(S.users.addSuccess);
    setTempCreds({ username: data.username, tempPassword: data.tempPassword });
    fetchUsers();
  };

  const handleReset = async () => {
    try {
      const data = await api.post(`/users/${resetTarget.id}/reset-password`);
      showSuccess(S.users.resetSuccess);
      setTempCreds({ username: data.username, tempPassword: data.tempPassword });
      setResetTarget(null);
      fetchUsers();
    } catch (err) {
      showError(err.message || S.users.resetFailed);
      setResetTarget(null);
    }
  };

  const handleDelete = async () => {
    try {
       await api.put(`/users/${deleteTarget.id}/status`, { status: "Inactive" });
      showSuccess(S.users.deleteSuccess);
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      showError(DELETE_ERROR_MESSAGES[err.code] || err.message || S.users.deleteFailed);
      setDeleteTarget(null);
    }
  };

  const canDelete = (u) => {
    return currentRole === "admin" && u && u.id !== user?.id && u.status === "Active";
  };
  const handleReactivate = async (u) => {
    try {
      await api.put(`/users/${u.id}/status`, { status: "Active" });
      showSuccess("تم إعادة تفعيل الحساب");
      fetchUsers();
    } catch (err) {
      showError(DELETE_ERROR_MESSAGES[err.code] || err.message);
    }
  };
  const handleSaveRoles = async () => {
    if (!rolesTarget || editingRoles.length === 0) return;
    try {
      await api.put(`/users/${rolesTarget.id}/roles`, { roles: editingRoles });
      showSuccess("تم تحديث أدوار الحساب");
      setRolesTarget(null);
      fetchUsers();
    } catch (err) {
      showError(DELETE_ERROR_MESSAGES[err.code] || err.message);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.fullName || "").toLowerCase().includes(q) ||
      (u.username || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q)
    );
  });

  return (
    <DashboardLayout
      activePage="users"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={S.users.pageTitle}
    >
      <div dir="rtl" className="w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: "#2F3A36" }}>
              {S.users.pageTitle}
            </h1>
            <p className="text-sm mt-1" style={{ color: "#7A8580" }}>
              {users.length > 0 ? `${users.length} ${S.common.users}` : ""}
            </p>
          </div>

          <div className="sm:mr-auto flex items-center gap-3">
            <div className="relative">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "#A8B0AB" }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={S.users.searchPlaceholder}
                className="pl-3.5 pr-9 py-2.5 rounded-xl text-sm w-64 focus:outline-none"
                style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9", color: "#2F3A36" }}
              />
            </div>

            {!isSecretary && (
              <button
                onClick={() => setShowAdd(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors hover:opacity-90"
                style={{ backgroundColor: "#4C8577", color: "#FBF7EF" }}
              >
                <Plus size={16} />
                {S.users.addButton}
              </button>
            )}
          </div>
        </div>

        {/* List */}
        <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}>
          {loading ? (
            <div className="py-16 text-center text-sm" style={{ color: "#A8B0AB" }}>
              {S.common.loading}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-sm" style={{ color: "#A8B0AB" }}>
              {S.users.emptyResult}
            </div>
          ) : (
            filtered.map((u) => {
              const initials = (u.fullName || u.username || S.users.initialsFallback).charAt(0);
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center px-5 py-4"
                  style={{ borderBottom: "1px solid #F3EFE3" }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-base font-bold shrink-0"
                      style={{ backgroundColor: "#4C8577", color: "#FBF7EF" }}
                    >
                      {initials}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: "#2F3A36" }}>
                        {u.fullName || "—"}
                      </p>
                      <p className="text-xs mt-0.5" dir="ltr" style={{ color: "#A8B0AB" }}>
                        {u.email || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:w-52 shrink-0">
                    <div className="chips" style={{ color: "#4A5551" }}>
                      <p className="text-xs" style={{ color: "#A8B0AB" }}>
                        {S.users.tableHeaderUsername}
                      </p>
                      <p className="text-sm font-medium" dir="ltr" style={{ color: "#2F3A36" }}>
                        {u.username}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:w-48 shrink-0">
                    {(u.roles?.length ? u.roles : [u.roleType]).filter(Boolean).map((role) => (
                      <span
                        key={role}
                        className="text-xs font-medium px-2 py-0.5 rounded-full"
                        style={{ color: "#4C8577", backgroundColor: "#4C857720" }}
                      >
                        {ROLE_LABELS[role] || role}
                      </span>
                    ))}
                    {u.status === "Inactive" && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full" style={{ color: "#C25B4A", backgroundColor: "#FBEAE7" }}>
                        موقوف
                      </span>
                    )}
                  </div>

                  <div className="sm:mr-auto shrink-0 flex items-center gap-2">
                    {!isSecretary && u.id !== user?.id && (
                      <button
                        onClick={() => {
                          setRolesTarget(u);
                          setEditingRoles(u.roles?.length ? [...u.roles] : u.roleType ? [u.roleType] : []);
                        }}
                        title="تعديل الأدوار"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:opacity-80"
                        style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
                      >
                        <Shield size={14} />
                        الأدوار
                      </button>
                    )}

                    {!isSecretary && u.id !== user?.id && (
                      <button
                        onClick={() => setResetTarget(u)}
                        title={S.users.resetButton}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:opacity-80"
                        style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9", color: "#4A5551" }}
                      >
                        <RotateCcw size={14} />
                        {S.users.resetButton}
                      </button>
                    )}

                    {!isSecretary && u.status === "Inactive" && (
                      <button
                        onClick={() => handleReactivate(u)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:opacity-80"
                        style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
                      >
                        <UserCheck size={14} />
                        تفعيل
                      </button>
                    )}

                    {canDelete(u) && (
                      <button
                        onClick={() => setDeleteTarget(u)}
                        title={S.users.deleteButton}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:opacity-80"
                        style={{ backgroundColor: "#FBEAE7", border: "1px solid #F1D4CD", color: "#C25B4A" }}
                      >
                        <Trash2 size={14} />
                        {S.users.deleteButton}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <AddUserModal
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        onCreated={handleCreated}
      />

      <ConfirmModal
        isOpen={!!resetTarget}
        title={S.users.confirmResetTitle}
        message={S.users.confirmResetMessage}
        confirmLabel={S.users.confirmResetLabel}
        variant="warning"
        onConfirm={handleReset}
        onCancel={() => setResetTarget(null)}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={S.users.confirmDeleteTitle}
        message={S.users.confirmDeleteMessage(
          deleteTarget?.fullName || deleteTarget?.username || ""
        )}
        confirmLabel={S.users.confirmDeleteLabel}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {rolesTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" dir="rtl">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm space-y-4 shadow-xl">
            <h3 className="text-base font-bold" style={{ color: "#2F3A36" }}>
              تعديل أدوار: {rolesTarget.fullName || rolesTarget.username}
            </h3>
            <div className="space-y-2">
              {["admin", "secretary", "teacher", "parent"].map((role) => (
                <label key={role} className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingRoles.includes(role)}
                    onChange={(e) =>
                      setEditingRoles((prev) => e.target.checked ? [...prev, role] : prev.filter((r) => r !== role))
                    }
                  />
                  <span>{ROLE_LABELS[role] || role}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                disabled={editingRoles.length === 0}
                onClick={handleSaveRoles}
                className="flex-1 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: "#4C8577" }}
              >
                حفظ
              </button>
              <button
                type="button"
                onClick={() => setRolesTarget(null)}
                className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
                style={{ border: "1px solid #E2DCCC", color: "#4A5551" }}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      <TempPasswordModal
        isOpen={!!tempCreds}
        username={tempCreds?.username}
        tempPassword={tempCreds?.tempPassword}
        onClose={() => setTempCreds(null)}
      />
    </DashboardLayout>
  );
}
