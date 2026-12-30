import { useState, useEffect, useCallback } from "react";
import { Send, UserRound, MessageSquare, Paperclip, Reply, X } from "lucide-react";

import DashboardLayout from "../../layouts/DashboardLayout";
import AttachmentModal from "../../components/AttachmentModal";
import { api } from "../../services/api";
import { useUser } from "../../context/UserContext";
import { useMessages } from "../../context/MessagesContext";
import { useToast } from "../../context/ToastContext";
import { strings as S } from "../../constants/strings";
import { formatShortDate, formatClock } from "../../utils/dates";

const ROLE_LABEL = {
  admin: S.adminMessages.roleAdmin,
  secretary: S.adminMessages.roleSecretary,
  teacher: S.adminMessages.roleTeacher,
  parent: "ولي أمر",
};

const formatDate = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return `${formatShortDate(date)} ${formatClock(date)}`;
};

export default function AdminMessagesPage({ onNavigate, onLogout }) {
  const { user } = useUser();
  const { messages, refresh: refreshMessages } = useMessages();
  const { showError, showSuccess } = useToast();

  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [attachmentOwner, setAttachmentOwner] = useState(null);

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get("/contacts");
      const list = Array.isArray(data) ? data.map((c) => ({
        ...c, id: c.userId, roleType: c.roles?.[0] || ""
      })) : [];
      setContacts(list);
      if (list.length && selectedId == null) {
        setSelectedId(list[0].userId);
      }
    } catch (err) {
      console.error("Admin Messages Contacts Error:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadContacts();
    refreshMessages();
  }, [loadContacts, refreshMessages]);

  const selected = contacts.find((c) => c.id === selectedId) || null;

  const thread = messages
    .filter(
      (m) =>
        m.subject === "admin-message" &&
        ((m.senderId === user.id && m.receiverId === selectedId) ||
          (m.receiverId === user.id && m.senderId === selectedId))
    )
    .sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt));

  const handleSend = async () => {
    const clean = text.trim();
    if (!clean || !selectedId || sending) return;

    setSending(true);
    try {
      await api.post("/messages", {
        receiverUserId: selectedId,
        text: clean,
        subject: "admin-message",
        ...(replyTarget ? { replyToMessageId: replyTarget.id } : {}),
      });
      setText("");
      setReplyTarget(null);
      await refreshMessages();
      showSuccess(S.adminMessages.sendSuccess);
    } catch (err) {
      console.error("Admin Messages Send Error:", err);
      showError(err.message);
    } finally {
      setSending(false);
    }
  };

  if (loading && contacts.length === 0) {
    return (
      <DashboardLayout
        activePage="admin-messages"
        onNavigate={onNavigate}
        onLogout={onLogout}
        pageTitle={S.adminMessages.pageTitle}
      >
        <div className="flex items-center justify-center py-16">
          <p className="text-sm" style={{ color: "#A8B0AB" }}>
            {S.common.loading}
          </p>
        </div>
      </DashboardLayout>
    );
  }

  if (contacts.length === 0) {
    return (
      <DashboardLayout
        activePage="admin-messages"
        onNavigate={onNavigate}
        onLogout={onLogout}
        pageTitle={S.adminMessages.pageTitle}
      >
        <div className="flex flex-col items-center justify-center py-16">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{ backgroundColor: "#4C857712", color: "#4C8577" }}
          >
            <MessageSquare size={22} />
          </div>
          <p className="text-sm font-medium" style={{ color: "#4A5551" }}>
            {S.adminMessages.noContacts}
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      activePage="admin-messages"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={S.adminMessages.pageTitle}
    >
      <div
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
        style={{ height: "70vh" }}
      >
        {/* جهات الاتصال */}
        <div
          className="rounded-2xl overflow-hidden lg:col-span-1"
          style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
        >
          <div className="px-4 py-3" style={{ borderBottom: "1px solid #F3EFE3" }}>
            <p className="text-sm font-bold" style={{ color: "#2F3A36" }}>
              {S.adminMessages.contactsTitle}
            </p>
          </div>

          <div className="overflow-y-auto" style={{ height: "calc(70vh - 49px)" }}>
            {contacts.map((contact) => {
              const isActive = contact.id === selectedId;
              return (
                <button
                  key={contact.id}
                  onClick={() => setSelectedId(contact.id)}
                  className="w-full text-right px-4 py-3.5 flex items-center gap-3"
                  style={{
                    backgroundColor: isActive ? "#FCFAF4" : "transparent",
                    borderBottom: "1px solid #F3EFE3",
                    borderRight: isActive ? "3px solid #4C8577" : "3px solid transparent",
                  }}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: "#4C857712", color: "#4C8577" }}
                  >
                    <UserRound size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm font-semibold truncate block" style={{ color: "#2F3A36" }}>
                      {contact.fullName || S.adminMessages.fallbackName}
                    </span>
                    <span className="text-[11px] block mt-0.5" style={{ color: "#A8B0AB" }}>
                      {ROLE_LABEL[contact.roleType] || contact.roleType}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* المحادثة */}
        <div
          className="rounded-2xl overflow-hidden lg:col-span-2 flex flex-col"
          style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
        >
          {!selected ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
                style={{ backgroundColor: "#4C857712", color: "#4C8577" }}
              >
                <Send size={22} />
              </div>
              <p className="text-sm font-medium" style={{ color: "#4A5551" }}>
                {S.adminMessages.noSelectionTitle}
              </p>
              <p className="text-xs mt-1" style={{ color: "#A8B0AB" }}>
                {S.adminMessages.noSelectionHint}
              </p>
            </div>
          ) : (
            <>
              <div
                className="px-5 py-4 flex items-center gap-3"
                style={{
                  borderBottom: "1px solid #EDE7D9",
                  background: "linear-gradient(135deg, #FFFFFF, #FCFAF4)",
                }}
              >
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: "#4C857715", color: "#4C8577" }}
                >
                  <UserRound size={20} />
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: "#2F3A36" }}>
                    {selected.fullName || S.adminMessages.fallbackName}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "#7A8580" }}>
                    {ROLE_LABEL[selected.roleType] || selected.roleType}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {thread.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-14">
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
                      style={{ backgroundColor: "#4C857712", color: "#4C8577" }}
                    >
                      <Send size={22} />
                    </div>
                    <p className="text-sm font-medium" style={{ color: "#4A5551" }}>
                      {S.adminMessages.emptyTitle}
                    </p>
                    <p className="text-xs mt-1 text-center" style={{ color: "#A8B0AB" }}>
                      {S.adminMessages.emptyHint}
                    </p>
                  </div>
                )}

                {thread.map((m) => {
                  const isMine = m.senderId === user.id;
                  const parentMsg = m.replyToMessageId ? thread.find((item) => item.id === m.replyToMessageId) : null;
                  return (
                    <div key={m.id} className={`flex ${isMine ? "justify-start" : "justify-end"}`}>
                      <div
                        className="max-w-[75%] rounded-2xl px-4 py-2.5"
                        style={{
                          backgroundColor: isMine ? "#4C8577" : "#FCFAF4",
                          color: isMine ? "#FBF7EF" : "#2F3A36",
                          border: isMine ? "none" : "1px solid #F3EFE3",
                        }}
                      >
                        {parentMsg && (
                          <div
                            className="text-[11px] mb-1.5 px-2.5 py-1 rounded-lg truncate"
                            style={{ backgroundColor: isMine ? "#FFFFFF20" : "#F0ECE2", opacity: 0.9 }}
                          >
                            ردًا على: {parentMsg.text}
                          </div>
                        )}
                        <p className="text-sm leading-6">{m.text}</p>
                        <div className="flex items-center justify-between gap-3 mt-1.5">
                          <p className="text-[10px]" style={{ opacity: 0.7 }}>
                            {formatDate(m.sentAt)}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReplyTarget(m)}
                              className="inline-flex items-center gap-1 text-[10px] hover:opacity-100"
                              style={{ opacity: 0.85 }}
                              title="رد"
                            >
                              <Reply size={11} />
                              رد
                            </button>
                            <button
                              type="button"
                              onClick={() => setAttachmentOwner({ messageId: m.id, canUpload: isMine })}
                              className="inline-flex items-center gap-1 text-[10px] hover:opacity-100"
                              style={{ opacity: 0.85 }}
                              title="المرفقات"
                            >
                              <Paperclip size={11} />
                              مرفقات
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {replyTarget && (
                <div
                  className="px-5 py-2 flex items-center justify-between gap-2 text-xs"
                  style={{ backgroundColor: "#F4F8F7", borderTop: "1px solid #E2ECE8", color: "#4A5551" }}
                >
                  <span className="truncate">الرد على: {replyTarget.text}</span>
                  <button type="button" onClick={() => setReplyTarget(null)} aria-label="إلغاء الرد">
                    <X size={14} />
                  </button>
                </div>
              )}

              <div
                className="px-5 py-4 flex items-center gap-2"
                style={{ borderTop: "1px solid #EDE7D9" }}
              >
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSend();
                  }}
                  placeholder={S.adminMessages.inputPlaceholder}
                  className="flex-1 rounded-xl py-2.5 px-3 text-sm outline-none"
                  style={{ border: "1px solid #E2DCCC", backgroundColor: "#FCFAF4", color: "#2F3A36" }}
                />
                <button
                  onClick={handleSend}
                  disabled={sending}
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: "#4C8577", opacity: sending ? 0.6 : 1 }}
                  title={S.adminMessages.sendTitleAttr}
                >
                  <Send size={16} style={{ color: "#FBF7EF" }} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {attachmentOwner && (
        <AttachmentModal
          owner={attachmentOwner}
          title="مرفقات الرسالة"
          onClose={() => setAttachmentOwner(null)}
        />
      )}
    </DashboardLayout>
  );
}
