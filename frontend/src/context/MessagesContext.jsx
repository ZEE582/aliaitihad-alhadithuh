import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useUser } from "./UserContext";
import { useChildren } from "./ChildrenContext";
import { useToast } from "./ToastContext";
import { formatShortDate, formatClock } from "../utils/dates";

const MessagesContext = createContext(null);
const formatDate = (value) => value ? `${formatShortDate(new Date(value))} ${formatClock(new Date(value))}` : "";
const normalize = (row, userId) => ({
  ...row, id: row.messageId, fromName: row.senderName, toName: row.receiverName,
  senderId: row.senderUserId, receiverId: row.receiverUserId, text: row.text,
  sentAt: row.messageTime, date: formatDate(row.messageTime),
  type: "direct", pending: false, isRead: !!row.readAt,
  fromRole: row.senderUserId === userId ? "self" : "other",
});
export function MessagesProvider({ children }) {
  const { user } = useUser();
  const { childrenList } = useChildren();
  const { showError } = useToast();
  const [messages, setMessages] = useState([]);
  const [contacts, setContacts] = useState([]);
  const refresh = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const [rows, directory] = await Promise.all([api.get("/messages"), api.get("/contacts")]);
      setMessages(Array.isArray(rows) ? rows.map((row) => normalize(row, user?.userId)) : []);
      setContacts(Array.isArray(directory) ? directory : []);
    } catch (err) { showError(err.message); }
  }, [user?.userId, showError]);
  useEffect(() => { refresh(); }, [refresh]);

  const recipientFor = (childId, explicitId) => {
    if (explicitId) return Number(explicitId);
    const child = childrenList.find((c) => Number(c.id) === Number(childId));
    if (user?.roleType === "parent") return child?.teacherUserId || null;
    // Office users receive the guardian from the child payload. Teachers get a
    // server-side inferred guardian because guardian PII is projected out.
    return child?.parent?.userId || child?.parentUserId || undefined;
  };
  const sendMessage = async ({ childId, receiverId, text, subject, replyToMessageId }) => {
    try {
      const receiverUserId = recipientFor(childId, receiverId);
      if (!receiverUserId && !childId) throw new Error("حدد مستلم الرسالة من قائمة جهات الاتصال.");
      const saved = await api.post("/messages", {
        childId: childId ? Number(childId) : undefined,
        ...(receiverUserId ? { receiverUserId } : {}),
        text, subject, replyToMessageId,
      });
      await refresh();
      return normalize(saved, user?.userId);
    } catch (err) { showError(err.message); throw err; }
  };
  const sendAnnouncement = async ({ childIds, text }) => {
    // Each private message needs an authorized recipient; no local-only broadcast.
    const results = await Promise.allSettled(childIds.map((childId) => sendMessage({ childId, text })));
    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length) throw new Error(`لم تُرسل ${failed.length} رسالة؛ تحقق من المستلمين.`);
    return results.map((r) => r.value);
  };
  const getMessagesForChild = (childId) => messages
    .filter((message) => Number(message.childId) === Number(childId))
    .sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt));
  return <MessagesContext.Provider value={{
    messages, contacts, sendMessage, sendAnnouncement, getMessagesForChild, refresh,
  }}>{children}</MessagesContext.Provider>;
}
export function useMessages() {
  const value = useContext(MessagesContext);
  if (!value) throw new Error("MessagesProvider is required");
  return value;
}
