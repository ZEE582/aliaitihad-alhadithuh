import { useState } from "react";
import {
  Send,
  Megaphone,
  X,
  Clock,
  UserRound,
  CheckCircle2,
  Timer,
  Paperclip,
  Reply,
} from "lucide-react";

import DashboardLayout from "../../layouts/DashboardLayout";
import AttachmentModal from "../../components/AttachmentModal";

import { useUser } from "../../context/UserContext";
import { useChildren } from "../../context/ChildrenContext";
import { useMessages } from "../../context/MessagesContext";
import { strings as S } from "../../constants/strings";

// ========================================
// استخراج اسم المعلم من بيانات الطفل
// ========================================

function getTeacherName(child) {
  return (
    child.teacherName ||
    child.teacher_name ||
    child.teacher?.name ||
    child.teacher?.fullName ||
    child.teacher ||
    S.messages.fallbackTeacher
  );
}

// ========================================
// استخراج اسم ولي الأمر
// ========================================

function getParentName(child) {
  return (
    child.parent?.name ||
    child.parentName ||
    child.parent_name ||
    child.parent?.fullName ||
    S.messages.fallbackParent
  );
}

// ========================================
// Chat Thread
// ========================================

function ChatThread({
  child,
  currentRoleType,
  currentName,
}) {
  const {
    getMessagesForChild,
    sendMessage,
  } = useMessages();

  const [text, setText] =
    useState("");

  const [sendNotice, setSendNotice] =
    useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const [attachmentOwner, setAttachmentOwner] = useState(null);

  // ========================================
  // الرسائل حسب الدور
  // ========================================

  const thread =
    getMessagesForChild(
      child.id,
      currentRoleType
    );

  // ========================================
  // تحديد الطرف الآخر
  // ========================================

  const isParent =
    currentRoleType === "parent";

  const otherPersonName =
    isParent
      ? getTeacherName(child)
      : getParentName(child);

  // ========================================
  // إرسال رسالة
  // ========================================

  const handleSend = async () => {
    const cleanText = text.trim();
    if (!cleanText) return;
    try {
      await sendMessage({
        childId: child.id,
        text: cleanText,
        ...(replyTarget ? { replyToMessageId: replyTarget.id } : {}),
      });
      setText("");
      setReplyTarget(null);
      setSendNotice({
        type: "success",
        text: currentRoleType === "parent"
          ? S.messages.sendNoticeParentSuccess({ teacherName: otherPersonName })
          : S.messages.sendNoticeTeacherSuccess({ parentName: otherPersonName }),
      });
    } catch (err) {
      setSendNotice({ type: "error", text: err.message });
    }
    setTimeout(() => setSendNotice(null), 3500);
  };

  // ========================================
  // عنوان المحادثة
  // ========================================

  const title =
    otherPersonName;

  const subtitle =
    isParent
      ? S.messages.subtitleParentView({ classroom: child.classroom })
      : S.messages.subtitleTeacherView({ childName: child.name });

  return (
    <div
      className="flex flex-col h-full"
      dir="rtl"
    >

      {/* ==================================
          Header
      ================================== */}

      <div
        className="px-5 py-4"
        style={{
          borderBottom:
            "1px solid #EDE7D9",
          background:
            "linear-gradient(135deg, #FFFFFF, #FCFAF4)",
        }}
      >
        <div className="flex items-center gap-3">

          {/* Avatar */}

          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor:
                "#4C857715",
              color: "#4C8577",
            }}
          >
            <UserRound size={20} />
          </div>

          <div>
            <p
              className="text-sm font-bold"
              style={{
                color: "#2F3A36",
              }}
            >
              {title}
            </p>

            <p
              className="text-xs mt-0.5"
              style={{
                color: "#7A8580",
              }}
            >
              {subtitle}
            </p>
          </div>
        </div>

        {/* ==================================
            تنبيه للمعلم
        ================================== */}

        {!isParent && (
          <div
            className="flex items-center gap-2 mt-3 rounded-xl px-3 py-2"
            style={{
              backgroundColor:
                "#FCFAF4",
              border:
                "1px solid #EDE7D9",
              color: "#7A8580",
            }}
          >
            <UserRound size={13} />

            <span className="text-[11px]">
              {S.messages.bannerTeacherHint}
            </span>
          </div>
        )}
      </div>

      {/* ==================================
          Messages
      ================================== */}

      <div
        className="flex-1 overflow-y-auto px-5 py-4 space-y-3"
      >

        {/* ==================================
            إشعار الإرسال
        ================================== */}

        {sendNotice && (
          <div
            className="rounded-2xl px-4 py-3 text-sm mb-4 flex items-start gap-2"
            style={{
              backgroundColor:
                sendNotice.type === "pending"
                  ? "#FFF8E7"
                  : "#EDF7F3",

              color:
                sendNotice.type === "pending"
                  ? "#8A6D3B"
                  : "#357463",

              border:
                sendNotice.type === "pending"
                  ? "1px solid #F3E3B5"
                  : "1px solid #CFE8DF",
            }}
          >
            {sendNotice.type === "pending" ? (
              <Timer
                size={17}
                className="shrink-0 mt-0.5"
              />
            ) : (
              <CheckCircle2
                size={17}
                className="shrink-0 mt-0.5"
              />
            )}

            <span>
              {sendNotice.text}
            </span>
          </div>
        )}

        {/* ==================================
            لا يوجد رسائل
        ================================== */}

        {thread.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14">

            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
              style={{
                backgroundColor:
                  "#4C857712",
                color: "#4C8577",
              }}
            >
              <Send size={22} />
            </div>

            <p
              className="text-sm font-medium"
              style={{
                color: "#4A5551",
              }}
            >
              {S.messages.emptyTitle}
            </p>

            <p
              className="text-xs mt-1 text-center"
              style={{
                color: "#A8B0AB",
              }}
            >
              {isParent
                ? S.messages.emptyParentHint
                : S.messages.emptyTeacherHint}
            </p>
          </div>
        )}

        {/* ==================================
            عرض الرسائل
        ================================== */}

        {thread.map((m) => {
          const isMine = m.fromRole === "self";

          const isPending = false;

          return (
            <div
              key={m.id}
              className={`flex ${
                isMine
                  ? "justify-start"
                  : "justify-end"
              }`}
            >
              <div
                className="max-w-[75%] rounded-2xl px-4 py-2.5"
                style={{
                  backgroundColor:
                    isMine
                      ? "#4C8577"
                      : "#FCFAF4",

                  color:
                    isMine
                      ? "#FBF7EF"
                      : "#2F3A36",

                  border:
                    isMine
                      ? "none"
                      : "1px solid #F3EFE3",

                  opacity:
                    isPending
                      ? 0.75
                      : 1,
                }}
              >

                {/* إعلان */}

                {m.type ===
                  "announcement" && (
                  <p
                    className="text-[10px] font-semibold mb-1 flex items-center gap-1"
                    style={{
                      opacity: 0.8,
                    }}
                  >
                    <Megaphone size={11} />
                    {S.messages.announcementBadge}
                  </p>
                )}

                {m.replyToMessageId && (() => {
                  const parentMsg = thread.find((item) => item.id === m.replyToMessageId);
                  return parentMsg ? (
                    <div
                      className="text-[11px] mb-1.5 px-2.5 py-1 rounded-lg truncate"
                      style={{ backgroundColor: isMine ? "#FFFFFF20" : "#F0ECE2", opacity: 0.9 }}
                    >
                      ردًا على: {parentMsg.text}
                    </div>
                  ) : null;
                })()}

                {/* نص الرسالة */}

                <p className="text-sm leading-6">
                  {m.text}
                </p>

                {/* الاسم والوقت + رد ومرفقات */}

                <div className="flex items-center justify-between gap-3 mt-1.5">
                  <p className="text-[10px]" style={{ opacity: 0.7 }}>
                    {m.fromName} · {m.date}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReplyTarget(m)}
                      className="inline-flex items-center gap-1 text-[10px] hover:opacity-100"
                      style={{ opacity: 0.85 }}
                    >
                      <Reply size={11} />
                      رد
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttachmentOwner({ messageId: m.id, canUpload: isMine })}
                      className="inline-flex items-center gap-1 text-[10px] hover:opacity-100"
                      style={{ opacity: 0.85 }}
                    >
                      <Paperclip size={11} />
                      مرفقات
                    </button>
                  </div>
                </div>

                {/* رسالة مؤجلة */}

                {isPending &&
                  isMine && (
                    <div
                      className="flex items-center gap-1 mt-2 text-[10px] font-semibold"
                      style={{
                        color:
                          "#F3D08A",
                      }}
                    >
                      <Clock size={11} />

                      {S.messages.pendingBadge}
                    </div>
                  )}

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

      {/* ==================================
          Input
      ================================== */}

      <div
        className="px-5 py-4 flex items-center gap-2"
        style={{
          borderTop:
            "1px solid #EDE7D9",
        }}
      >

        <input
          type="text"
          value={text}
          onChange={(e) =>
            setText(e.target.value)
          }
          onKeyDown={(e) => {
            if (
              e.key === "Enter"
            ) {
              handleSend();
            }
          }}
          placeholder={
            isParent
              ? S.messages.inputParentPlaceholder
              : S.messages.inputTeacherPlaceholder
          }
          className="flex-1 rounded-xl py-2.5 px-3 text-sm outline-none"
          style={{
            border:
              "1px solid #E2DCCC",
            backgroundColor:
              "#FCFAF4",
            color: "#2F3A36",
          }}
        />

        <button
          onClick={handleSend}
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor:
              "#4C8577",
          }}
          title={S.messages.sendTitleAttr}
        >
          <Send
            size={16}
            style={{
              color: "#FBF7EF",
            }}
          />
        </button>
      </div>
      {attachmentOwner && (
        <AttachmentModal
          owner={attachmentOwner}
          title="مرفقات الرسالة"
          onClose={() => setAttachmentOwner(null)}
        />
      )}
    </div>
  );
}

// ========================================
// Announcement Modal
// ========================================

function AnnouncementModal({
  childIds,
  fromName,
  onClose,
}) {
  const {
    sendAnnouncement,
  } = useMessages();

  const [text, setText] =
    useState("");

  const handleSend = async () => {
    if (!text.trim()) {
      return;
    }

    try {
      await sendAnnouncement({ childIds, fromName, text: text.trim() });
      onClose();
    } catch (err) {
      // Keep the dialog open: the context reports the exact server failure.
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 flex items-center justify-center p-4 z-50"
      style={{
        backgroundColor:
          "#00000040",
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6"
        style={{
          backgroundColor:
            "#FFFFFF",
        }}
      >

        <div className="flex items-center justify-between mb-4">

          <h3
            className="text-lg font-bold flex items-center gap-2"
            style={{
              color: "#2F3A36",
            }}
          >
            <Megaphone
              size={18}
              style={{
                color: "#4C8577",
              }}
            />

            {S.messages.announcementModalTitle}
          </h3>

          <button
            onClick={onClose}
            style={{
              color: "#A8B0AB",
            }}
          >
            <X size={20} />
          </button>
        </div>

        <p
          className="text-xs mb-3"
          style={{
            color: "#A8B0AB",
          }}
        >
          {S.messages.announcementModalDesc}
          {" "}
          ({childIds.length}{" "}
          {childIds.length === 1
            ? S.messages.announcementCountSingular
            : S.messages.announcementCountPlural})
        </p>

        <textarea
          value={text}
          onChange={(e) =>
            setText(e.target.value)
          }
          rows={4}
          placeholder={S.messages.announcementPlaceholder}
          className="w-full rounded-xl py-2.5 px-3 text-sm outline-none resize-none mb-4"
          style={{
            border:
              "1px solid #E2DCCC",
            backgroundColor:
              "#FCFAF4",
            color: "#2F3A36",
          }}
        />

        <div className="flex gap-3">

          <button
            onClick={onClose}
            className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
            style={{
              border:
                "1px solid #E2DCCC",
              color: "#4A5551",
            }}
          >
            {S.messages.announcementCancel}
          </button>

          <button
            onClick={handleSend}
            className="flex-1 rounded-xl py-2.5 text-sm font-semibold text-white"
            style={{
              backgroundColor:
                "#4C8577",
            }}
          >
            {S.messages.announcementSend}
          </button>

        </div>
      </div>
    </div>
  );
}

// ========================================
// Messages Page
// ========================================

export default function MessagesPage({
  onNavigate,
  onLogout,
}) {
  const { user } = useUser();

  const {
    childrenList,
  } = useChildren();

  const {
    getMessagesForChild,
  } = useMessages();

  // ========================================
  // الأطفال حسب الدور
  // ========================================

  // GET /children is already scoped server-side for every role.
  const relevantChildren = childrenList;

  const [
    selectedChildId,
    setSelectedChildId,
  ] = useState(
    relevantChildren[0]?.id ||
      null
  );

  const [
    announcementOpen,
    setAnnouncementOpen,
  ] = useState(false);

  const selectedChild =
    relevantChildren.find((c) => c.id === selectedChildId) || relevantChildren[0] || null;

  // ========================================
  // لا يوجد أطفال
  // ========================================

  if (
    relevantChildren.length === 0
  ) {
    return (
      <DashboardLayout
        activePage="messages"
        onNavigate={onNavigate}
        onLogout={onLogout}
        pageTitle={S.messages.pageTitle}
      >
        <div className="flex flex-col items-center justify-center py-16">

          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{
              backgroundColor:
                "#4C857712",
              color: "#4C8577",
            }}
          >
            <Send size={22} />
          </div>

          <p
            className="text-sm font-medium"
            style={{
              color: "#4A5551",
            }}
          >
            {S.messages.noThreads}
          </p>

        </div>
      </DashboardLayout>
    );
  }

  // ========================================
  // واجهة ولي الأمر
  // ========================================

  if (user.roleType === "parent") {
    return (
      <DashboardLayout
        activePage="messages"
        onNavigate={onNavigate}
        onLogout={onLogout}
        pageTitle={S.messages.pageTitle}
      >
        <div className="flex justify-end mb-3">
          <button type="button" onClick={() => onNavigate?.("admin-messages")}
            className="rounded-xl border border-[#4C8577] text-[#4C8577] px-4 py-2 text-xs font-semibold">
            رسائل الإدارة
          </button>
        </div>
        {relevantChildren.length > 1 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {relevantChildren.map((child) => {
              const active = (selectedChild?.id === child.id);
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedChildId(child.id)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold transition"
                  style={{
                    backgroundColor: active ? "#4C8577" : "#FFFFFF",
                    color: active ? "#FBF7EF" : "#4A5551",
                    border: "1px solid #EDE7D9",
                  }}
                >
                  {child.name}
                </button>
              );
            })}
          </div>
        )}
        <div
          className="rounded-2xl overflow-hidden"
          style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9", height: "70vh" }}
        >
          {selectedChild && (
            <ChatThread
              child={selectedChild}
              currentRoleType="parent"
              currentName={user.fullName || user.username}
            />
          )}
        </div>
      </DashboardLayout>
    );
  }

  // ========================================
  // واجهة المعلم
  // ========================================

  return (
    <DashboardLayout
      activePage="messages"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={S.messages.pageTitle}
    >

      {/* إعلان عام */}

      <div className="flex items-center justify-end mb-4">

        <button
          onClick={() =>
            setAnnouncementOpen(
              true
            )
          }
          className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
          style={{
            backgroundColor:
              "#4C8577",
          }}
        >
          <Megaphone size={16} />

          {S.messages.announceAllButton}
        </button>

      </div>

      <div
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
        style={{
          height: "65vh",
        }}
      >

        {/* ==================================
            قائمة الطلاب
        ================================== */}

        <div
          className="rounded-2xl overflow-hidden lg:col-span-1"
          style={{
            backgroundColor:
              "#FFFFFF",

            border:
              "1px solid #EDE7D9",
          }}
        >

          <div className="overflow-y-auto h-full">

            {relevantChildren.map(
              (child) => {

                const thread =
                  getMessagesForChild(
                    child.id,
                    user.roleType
                  );

                const lastMsg =
                  thread[
                    thread.length - 1
                  ];

                const isActive =
                  child.id ===
                  selectedChildId;

                return (
                  <button
                    key={child.id}
                    onClick={() =>
                      setSelectedChildId(
                        child.id
                      )
                    }
                    className="w-full text-right px-4 py-3.5 flex items-center gap-3"
                    style={{
                      backgroundColor:
                        isActive
                          ? "#FCFAF4"
                          : "transparent",

                      borderBottom:
                        "1px solid #F3EFE3",

                      borderRight:
                        isActive
                          ? "3px solid #4C8577"
                          : "3px solid transparent",
                    }}
                  >

                    {/* صورة/رمز الطفل */}

                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor:
                          "#4C857712",
                        color:
                          "#4C8577",
                      }}
                    >
                      <UserRound size={17} />
                    </div>

                    <div className="min-w-0 flex-1">

                      <div className="flex items-center justify-between gap-2">

                        <span
                          className="text-sm font-semibold truncate"
                          style={{
                            color:
                              "#2F3A36",
                          }}
                        >
                          {getParentName(child)}
                        </span>

                      </div>

                      <span
                        className="text-[11px] block mt-0.5"
                        style={{
                          color:
                            "#A8B0AB",
                        }}
                      >
                        {S.messages.studentItemSubtitle({ childName: child.name })}
                      </span>

                      <span
                        className="text-xs truncate block mt-1"
                        style={{
                          color:
                            "#A8B0AB",
                        }}
                      >
                        {lastMsg
                          ? lastMsg.text
                          : S.messages.studentNoMessages}
                      </span>

                    </div>

                  </button>
                );
              }
            )}

          </div>
        </div>

        {/* ==================================
            المحادثة
        ================================== */}

        <div
          className="rounded-2xl overflow-hidden lg:col-span-2"
          style={{
            backgroundColor:
              "#FFFFFF",

            border:
              "1px solid #EDE7D9",
          }}
        >

          {selectedChild && (
            <ChatThread
              child={
                selectedChild
              }

              currentRoleType={user.roleType}

              currentName={
                user?.fullName || user?.username
              }
            />
          )}

        </div>

      </div>

      {/* ==================================
          Announcement Modal
      ================================== */}

      {announcementOpen && (
        <AnnouncementModal
          childIds={relevantChildren.map(
            (c) => c.id
          )}

          fromName={
            user?.fullName || user?.username
          }

          onClose={() =>
            setAnnouncementOpen(
              false
            )
          }
        />
      )}

    </DashboardLayout>
  );
}
