import { useState } from "react";
import {
  Search,
  Plus,
  Eye,
  Phone,
  Users,
  UserCheck,
  X,
  Mail,
  Pencil,
  Link2,
  Unlink,
} from "lucide-react";

import DashboardLayout from "../../layouts/DashboardLayout";
import ParentForm from "./ParentForm";
import ConfirmModal from "../../components/ConfirmModal";
import TempPasswordModal from "../../components/TempPasswordModal";
import { useParents } from "../../context/ParentsContext";
import { useChildren } from "../../context/ChildrenContext";
import { strings as S } from "../../constants/strings";

function StatusBadge({ status, onClick }) {
  const isActive = status === "نشط";
  const style = {
    backgroundColor: isActive ? "#4C857720" : "#C25B4A20",
    color: isActive ? "#4C8577" : "#C25B4A",
  };
  const className = "text-xs font-medium px-2.5 py-1 rounded-full";

  if (!onClick) {
    return <span className={className} style={style}>{status}</span>;
  }

  return (
    <button
      onClick={onClick}
      className={`${className} transition-all hover:opacity-80`}
      style={style}
      title={S.parents.statusToggleTitle}
    >
      {status}
    </button>
  );
}

function ParentDetails({ parent, childrenList, onLink, onUnlink, onClose }) {
  const [childId, setChildId] = useState("");
  const [relationType, setRelationType] = useState("Father");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!parent) return null;
  const linked = parent.raw?.children || [];
  const linkedIds = new Set(linked.map((c) => c.childId));
  const available = (childrenList || []).filter((c) => !linkedIds.has(c.id));
  const handleLink = async () => {
    if (!childId || !verified || busy) return;
    setBusy(true);
    const res = await onLink(parent.id, childId, relationType, true);
    setBusy(false);
    if (res?.success) { setChildId(""); setVerified(false); }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "#00000040" }}
    >
      <div
        className="w-full max-w-md rounded-3xl overflow-hidden"
        style={{
          backgroundColor: "#FFFFFF",
          boxShadow: "0 20px 60px rgba(47,58,54,0.15)",
        }}
      >
        {/* Header */}
        <div
          className="p-6"
          style={{
            backgroundColor: "#FCFAF4",
            borderBottom: "1px solid #EDE7D9",
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-bold"
                style={{
                  backgroundColor: "#4C8577",
                  color: "#FBF7EF",
                }}
              >
                {parent.name?.charAt(0) || S.parents.rowAvatarFallback}
              </div>

              <div>
                <h3
                  className="text-lg font-bold"
                  style={{ color: "#2F3A36" }}
                >
                  {parent.name}
                </h3>

                <p
                  className="text-xs mt-1"
                  style={{ color: "#7A8580" }}
                >
                  {S.parents.parentRole}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:opacity-70"
              style={{
                color: "#A8B0AB",
                backgroundColor: "#FFFFFF",
              }}
            >
              <X size={19} />
            </button>
          </div>
        </div>

        {/* Details */}
        <div className="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: "#FCFAF4",
              border: "1px solid #F3EFE3",
            }}
          >
            <div className="flex items-center gap-3">
              <Phone size={17} style={{ color: "#4C8577" }} />

              <div>
                <p
                  className="text-xs"
                  style={{ color: "#A8B0AB" }}
                >
                  {S.parents.detailPhoneLabel}
                </p>

                <p
                  className="text-sm font-medium mt-0.5"
                  style={{ color: "#2F3A36" }}
                >
                  {parent.phone || S.parents.detailPhoneFallback}
                </p>
              </div>
            </div>
          </div>

          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: "#FCFAF4",
              border: "1px solid #F3EFE3",
            }}
          >
            <div className="flex items-center gap-3">
              <Mail size={17} style={{ color: "#4C8577" }} />

              <div>
                <p
                  className="text-xs"
                  style={{ color: "#A8B0AB" }}
                >
                  {S.parents.detailEmailLabel}
                </p>

                <p
                  className="text-sm font-medium mt-0.5"
                  style={{ color: "#2F3A36" }}
                >
                  {parent.email || S.parents.detailEmailFallback}
                </p>
              </div>
            </div>
          </div>

          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: "#FCFAF4",
              border: "1px solid #F3EFE3",
            }}
          >
            <div className="flex items-center gap-3">
              <Users size={17} style={{ color: "#4C8577" }} />

              <div>
                <p
                  className="text-xs"
                  style={{ color: "#A8B0AB" }}
                >
                  {S.parents.detailChildrenLabel}
                </p>

                <div className="mt-1.5 space-y-1.5">
                  {linked.length === 0 ? (
                    <p className="text-sm font-medium" style={{ color: "#2F3A36" }}>{S.parents.detailChildrenFallback}</p>
                  ) : (
                    linked.map((child) => (
                      <div key={child.childId} className="flex items-center justify-between gap-2 text-xs">
                        <span>{child.name} ({child.relationType})</span>
                        <button
                          type="button"
                          onClick={() => onUnlink(parent.id, child.childId)}
                          className="inline-flex items-center gap-1 text-[#C25B4A] hover:opacity-75"
                          title="فك الارتباط"
                        >
                          <Unlink size={12} />
                          فك
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl p-4 space-y-2.5" style={{ backgroundColor: "#F4F8F7", border: "1px solid #E2ECE8" }}>
            <p className="text-xs font-bold flex items-center gap-1.5" style={{ color: "#2F3A36" }}>
              <Link2 size={14} style={{ color: "#4C8577" }} />
              ربط طفل بولي الأمر
            </p>
            <select
              value={childId}
              onChange={(e) => setChildId(e.target.value)}
              className="w-full rounded-xl p-2 text-xs"
              style={{ border: "1px solid #E2DCCC", backgroundColor: "#FFFFFF" }}
            >
              <option value="">اختر طفلًا</option>
              {available.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={relationType}
              onChange={(e) => setRelationType(e.target.value)}
              className="w-full rounded-xl p-2 text-xs"
              style={{ border: "1px solid #E2DCCC", backgroundColor: "#FFFFFF" }}
            >
              <option value="Father">أب</option>
              <option value="Mother">أم</option>
              <option value="Grandparent">جد/جدة</option>
              <option value="Other">ولي أمر آخر</option>
            </select>
            <label className="flex items-start gap-2 text-[11px]" style={{ color: "#4A5551" }}>
              <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="mt-0.5" />
              <span>تم التحقق من هوية ولي الأمر وصلة القرابة.</span>
            </label>
            <button
              type="button"
              disabled={!childId || !verified || busy}
              onClick={handleLink}
              className="w-full rounded-xl py-2 text-xs font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "#4C8577" }}
            >
              حفظ الربط
            </button>
          </div>

          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: "#FCFAF4",
              border: "1px solid #F3EFE3",
            }}
          >
            <div className="flex items-center gap-3">
              <UserCheck size={17} style={{ color: "#4C8577" }} />

              <div>
                <p
                  className="text-xs"
                  style={{ color: "#A8B0AB" }}
                >
                  {S.parents.detailStatusLabel}
                </p>

                <div className="mt-1">
                  <StatusBadge status={parent.status} />
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full rounded-xl py-3 text-sm font-semibold mt-2"
            style={{
              backgroundColor: "#4C8577",
              color: "#FFFFFF",
            }}
          >
            {S.parents.detailCloseButton}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ParentsList({ onNavigate, onLogout }) {
  const {
    parentsList,
    addParent,
    updateParent,
    linkChild,
    unlinkChild,
    deleteParent,
  } = useParents();
  const { childrenList, refreshChildren } = useChildren();

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingParent, setEditingParent] = useState(null);
  const [viewingParent, setViewingParent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [createdCredentials, setCreatedCredentials] = useState(null);

  const filtered = parentsList.filter(
    (p) =>
      p.name.includes(search) ||
      p.childrenNames.includes(search)
  );

  const activeParents = parentsList.filter(
    (p) => p.status === "نشط"
  ).length;

  const handleAddClick = () => {
    setEditingParent(null);
    setFormOpen(true);
  };

  const handleSave = async (formData) => {
    const result = editingParent ? await updateParent(editingParent.id, formData) : await addParent(formData);
    if (result?.error) return;
    if (!editingParent && result?.credentials?.tempPassword) {
      setCreatedCredentials({
        username: result.credentials.username,
        tempPassword: result.credentials.tempPassword,
      });
    }
    setFormOpen(false);
    setEditingParent(null);
  };

  const confirmDelete = () => {
    if (deleteTarget) {
      deleteParent(deleteTarget);
    }

    setDeleteTarget(null);
  };

  return (
    <DashboardLayout
      activePage="parents"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={S.parents.pageTitle}
    >
      {/* Intro */}
      <div className="mb-5">
        <p
          className="text-sm"
          style={{ color: "#7A8580" }}
        >
          {S.parents.introText}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        <div
          className="rounded-2xl p-4 flex items-center gap-3"
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #EDE7D9",
          }}
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: "#EAF2EF" }}
          >
            <Users
              size={19}
              style={{ color: "#4C8577" }}
            />
          </div>

          <div>
            <p
              className="text-xs"
              style={{ color: "#A8B0AB" }}
            >
              {S.parents.statsTotalLabel}
            </p>

            <p
              className="text-lg font-bold mt-0.5"
              style={{ color: "#2F3A36" }}
            >
              {parentsList.length}
            </p>
          </div>
        </div>

        <div
          className="rounded-2xl p-4 flex items-center gap-3"
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #EDE7D9",
          }}
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: "#EAF2EF" }}
          >
            <UserCheck
              size={19}
              style={{ color: "#4C8577" }}
            />
          </div>

          <div>
            <p
              className="text-xs"
              style={{ color: "#A8B0AB" }}
            >
              {S.parents.statsActiveLabel}
            </p>

            <p
              className="text-lg font-bold mt-0.5"
              style={{ color: "#2F3A36" }}
            >
              {activeParents}
            </p>
          </div>
        </div>
      </div>

      {/* Search + Add */}
      <div className="flex items-center justify-between mb-5 gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            size={16}
            className="absolute top-1/2 -translate-y-1/2 right-3"
            style={{ color: "#A8B0AB" }}
          />

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={S.parents.searchPlaceholder}
            className="w-full rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none"
            style={{
              border: "1px solid #E2DCCC",
              backgroundColor: "#FFFFFF",
              color: "#2F3A36",
            }}
          />
        </div>

        <button
          onClick={handleAddClick}
          className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shrink-0 hover:opacity-90"
          style={{ backgroundColor: "#4C8577" }}
        >
          <Plus size={18} />
          {S.parents.addButton}
        </button>
      </div>

      {/* Table */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid #EDE7D9",
        }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr
                style={{
                  backgroundColor: "#FCFAF4",
                  borderBottom: "1px solid #EDE7D9",
                }}
              >
                <th
                  className="text-right px-5 py-3 font-medium"
                  style={{ color: "#7A8580" }}
                >
                  {S.common.tableHeaderName}
                </th>

                <th
                  className="text-right px-5 py-3 font-medium"
                  style={{ color: "#7A8580" }}
                >
                  {S.common.tableHeaderContact}
                </th>

                <th
                  className="text-right px-5 py-3 font-medium"
                  style={{ color: "#7A8580" }}
                >
                  {S.parents.detailChildrenLabel}
                </th>

                <th
                  className="text-right px-5 py-3 font-medium"
                  style={{ color: "#7A8580" }}
                >
                  {S.parents.detailStatusLabel}
                </th>

                <th
                  className="text-right px-5 py-3 font-medium"
                  style={{ color: "#7A8580" }}
                >
                  {S.common.tableHeaderActions}
                </th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((p) => (
                <tr
                  key={p.id}
                  className="hover:bg-[#FCFAF4] transition-colors"
                  style={{
                    borderBottom: "1px solid #F3EFE3",
                  }}
                >
                  <td
                    className="px-5 py-3 font-medium"
                    style={{ color: "#2F3A36" }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0"
                        style={{
                          backgroundColor: "#EAF2EF",
                          color: "#4C8577",
                        }}
                      >
                        {p.name?.charAt(0) || S.parents.rowAvatarFallback}
                      </div>

                      {p.name}
                    </div>
                  </td>

                  <td
                    className="px-5 py-3"
                    style={{ color: "#4A5551" }}
                  >
                    <span className="flex items-center gap-1.5">
                      <Phone
                        size={13}
                        style={{ color: "#A8B0AB" }}
                      />
                      {p.phone}
                    </span>
                  </td>

                  <td
                    className="px-5 py-3"
                    style={{ color: "#4A5551" }}
                  >
                    <span className="flex items-center gap-1.5">
                      <Users
                        size={13}
                        style={{ color: "#A8B0AB" }}
                      />
                      {p.childrenNames}
                    </span>
                  </td>

                  <td className="px-5 py-3">
                    <StatusBadge
                      status={p.status}
                    />
                  </td>

                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setViewingParent(p)
                        }
                        className="p-1.5 rounded-lg hover:opacity-70"
                        style={{ color: "#6E8FB0" }}
                        title={S.common.viewDetails}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        onClick={() => {
                          setEditingParent(p);
                          setFormOpen(true);
                        }}
                        className="p-1.5 rounded-lg hover:opacity-70"
                        style={{ color: "#4C8577" }}
                        title="تعديل بيانات ولي الأمر"
                      >
                        <Pencil size={16} />
                      </button>

                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-10">
            <div
              className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center"
              style={{ backgroundColor: "#FCFAF4" }}
            >
              <Users
                size={20}
                style={{ color: "#A8B0AB" }}
              />
            </div>

            <p
              className="text-sm"
              style={{ color: "#A8B0AB" }}
            >
              {S.common.noSearchResults}
            </p>
          </div>
        )}
      </div>

      {/* Parent Form */}
      {formOpen && (
        <ParentForm
          initialData={editingParent}
          onClose={() => {
            setFormOpen(false);
            setEditingParent(null);
          }}
          onSave={handleSave}
        />
      )}

      {/* Parent Details */}
      {viewingParent && (
        <ParentDetails
          parent={parentsList.find((item) => item.id === viewingParent.id) || viewingParent}
          childrenList={childrenList}
          onLink={async (gId, cId, rel, v) => {
            const res = await linkChild(gId, cId, rel, v);
            if (res?.success) await refreshChildren();
            return res;
          }}
          onUnlink={async (gId, cId) => {
            const res = await unlinkChild(gId, cId);
            if (res?.success) await refreshChildren();
            return res;
          }}
          onClose={() => setViewingParent(null)}
        />
      )}

      <TempPasswordModal
        isOpen={!!createdCredentials}
        username={createdCredentials?.username}
        tempPassword={createdCredentials?.tempPassword}
        onClose={() => setCreatedCredentials(null)}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={S.parents.confirmDeleteTitle}
        message={S.parents.confirmDeleteMessage}
        confirmLabel={S.parents.confirmDeleteLabel}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
