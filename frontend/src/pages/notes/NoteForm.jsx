import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useChildren } from "../../context/ChildrenContext";
import { strings as S } from "../../constants/strings";
import { api } from "../../services/api";

const noteTypes = S.noteForm.formTypes;

export default function NoteForm({
  initialData = null,
  initialChildName = "",
  onClose,
  onSave,
}) {
  const { childrenList } = useChildren();

  const isEdit = !!initialData;

  const defaultChild =
    initialChildName ||
    initialData?.childName ||
    childrenList[0]?.name ||
    "";

  const defaultChildId =
    initialData?.childId ||
    childrenList.find((child) => child.name === defaultChild)?.id ||
    childrenList[0]?.id ||
    "";

  const [form, setForm] = useState({
    childId: defaultChildId,
    childName: defaultChild,
    type: initialData?.type || noteTypes[0],
    text: initialData?.text || "",
    receiverUserId: "",
  });
  const [contacts, setContacts] = useState([]);
  useEffect(() => {
    let active = true;
    api.get("/contacts").then((rows) => { if (active) setContacts(Array.isArray(rows) ? rows : []); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({
      ...prev,
      [field]: e.target.value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!form.childId || !form.receiverUserId || !form.text.trim()) {
      return;
    }
    onSave && onSave(form);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 flex items-center justify-center p-4 z-50"
      style={{
        backgroundColor: "#00000040",
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6"
        style={{
          backgroundColor: "#FFFFFF",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h3
            className="text-lg font-bold"
            style={{
              color: "#2F3A36",
            }}
          >
            {isEdit
              ? S.noteForm.titleEdit
              : S.noteForm.titleAdd}
          </h3>

          <button
            type="button"
            onClick={onClose}
            style={{
              color: "#A8B0AB",
            }}
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          {/* Child */}
          <div>
            <label
              className="block text-sm font-medium mb-1.5"
              style={{
                color: "#2F3A36",
              }}
            >
              {S.noteForm.fieldChild}
            </label>

            {childrenList.length === 0 ? (
              <p
                className="text-xs"
                style={{
                  color: "#C25B4A",
                }}
              >
                {S.noteForm.noChildren}
              </p>
            ) : (
              <select
                value={form.childId}
                onChange={(e) => {
                  const child = childrenList.find(
                    (item) => String(item.id) === e.target.value
                  );
                  setForm((prev) => ({
                    ...prev,
                    childId: child?.id,
                    childName: child?.name || "",
                  }));
                }}
                className="w-full rounded-xl py-2.5 px-3 text-sm outline-none"
                style={{
                  border: "1px solid #E2DCCC",
                  backgroundColor: "#FCFAF4",
                  color: "#2F3A36",
                }}
              >
                {childrenList.map((child) => (
                  <option
                    key={child.id}
                    value={child.id}
                  >
                    {child.name} — {child.classroom}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Type */}
          <label className="block text-sm font-medium">المستلم *
            <select required value={form.receiverUserId} onChange={handleChange("receiverUserId")}
              className="block w-full rounded-xl py-2.5 px-3 mt-1 border border-[#E2DCCC]">
              <option value="">اختر المستلم</option>
              {contacts.map((contact) => <option key={contact.userId} value={contact.userId}>{contact.fullName}</option>)}
            </select>
          </label>
          <div>
            <label
              className="block text-sm font-medium mb-1.5"
              style={{
                color: "#2F3A36",
              }}
            >
              {S.noteForm.fieldType}
            </label>

            <select
              value={form.type}
              onChange={handleChange("type")}
              className="w-full rounded-xl py-2.5 px-3 text-sm outline-none"
              style={{
                border: "1px solid #E2DCCC",
                backgroundColor: "#FCFAF4",
                color: "#2F3A36",
              }}
            >
              {noteTypes.map((type) => (
                <option
                  key={type}
                  value={type}
                >
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Text */}
          <div>
            <label
              className="block text-sm font-medium mb-1.5"
              style={{
                color: "#2F3A36",
              }}
            >
              {S.noteForm.fieldText}
            </label>

            <textarea
              value={form.text}
              onChange={handleChange("text")}
              required
              rows={4}
              placeholder={S.noteForm.textPlaceholder}
              className="w-full rounded-xl py-2.5 px-3 text-sm outline-none resize-none"
              style={{
                border: "1px solid #E2DCCC",
                backgroundColor: "#FCFAF4",
                color: "#2F3A36",
              }}
            />
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
              style={{
                border: "1px solid #E2DCCC",
                color: "#4A5551",
                backgroundColor: "#FFFFFF",
              }}
            >
              {S.noteForm.cancel}
            </button>

            <button
              type="submit"
              disabled={childrenList.length === 0}
              className="flex-1 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              style={{
                backgroundColor: "#4C8577",
              }}
            >
              {isEdit
                ? S.noteForm.submitEdit
                : S.noteForm.submitAdd}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
