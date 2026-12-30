import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, getAuthToken } from "../services/api";
import { useToast } from "./ToastContext";
import { formatDate } from "../utils/dates";

const NotesContext = createContext(null);
const normalize = (row) => ({
  ...row, id: row.noteId, noteScope: "child", childId: row.childId,
  childName: row.childName || "", type: row.noteCategory,
  text: row.noteText, author: row.senderName,
  date: row.noteDate ? formatDate(new Date(row.noteDate)) : "",
  senderId: row.senderUserId, receiverId: row.receiverUserId,
  receiverName: row.receiverName,
});
export function NotesProvider({ children }) {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();
  const fetchNotes = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const rows = await api.get("/notes");
      setNotes(Array.isArray(rows) ? rows.map(normalize) : []);
    } catch (err) { showError(err.message); }
    finally { setLoading(false); }
  }, [showError]);
  useEffect(() => { fetchNotes(); }, [fetchNotes]);
  const addNote = async (form) => {
    try {
      const row = await api.post("/notes", {
        childId: Number(form.childId), receiverUserId: Number(form.receiverUserId),
        noteText: form.text, noteCategory: form.type,
      });
      await fetchNotes();
      showSuccess("تم حفظ الملاحظة");
      return normalize(row);
    } catch (err) { showError(err.message); return { error: err.message }; }
  };
  const unsupported = async () => {
    const error = "الملاحظات التاريخية لا تُحذف أو تُعدّل من هذه الواجهة.";
    showError(error);
    return { error };
  };
  return <NotesContext.Provider value={{
    notes, loading, fetchNotes, addNote, updateNote: unsupported, deleteNote: unsupported,
    getChildNotes: (id) => notes.filter((note) => Number(note.childId) === Number(id)),
  }}>{children}</NotesContext.Provider>;
}
export function useNotes() {
  const value = useContext(NotesContext);
  if (!value) throw new Error("NotesProvider is required");
  return value;
}
