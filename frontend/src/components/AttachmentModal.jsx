import { useCallback, useEffect, useState } from "react";
import { Paperclip, Download, Upload, X, FileText } from "lucide-react";
import { api, getAuthToken } from "../services/api";

const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:26043/api";

export default function AttachmentModal({ owner, title = "المرفقات الخاصة", onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = owner.messageId
    ? `messageId=${encodeURIComponent(owner.messageId)}`
    : `childId=${encodeURIComponent(owner.childId)}&attendanceDate=${encodeURIComponent(owner.attendanceDate)}`;

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get(`/attachments?${query}`);
      setRows(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "تعذر تحميل المرفقات");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleDownload = async (row) => {
    setError("");
    try {
      const response = await fetch(`${API_BASE_URL}/attachments/${row.attachmentId}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || "تعذر فتح المرفق");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = row.originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || "تعذر فتح المرفق");
    }
  };

  const handleUpload = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      if (owner.messageId) {
        body.append("messageId", String(owner.messageId));
      } else {
        body.append("childId", String(owner.childId));
        body.append("attendanceDate", String(owner.attendanceDate));
      }
      await api.upload("/attachments", body);
      setFile(null);
      await refresh();
    } catch (err) {
      setError(err.message || "تعذر رفع المرفق");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div
        className="w-full max-w-lg rounded-3xl overflow-hidden shadow-xl"
        style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
      >
        <div
          className="px-6 py-4 flex items-center justify-between"
          style={{ backgroundColor: "#FCFAF4", borderBottom: "1px solid #EDE7D9" }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
            >
              <Paperclip size={17} />
            </div>
            <h3 className="text-sm font-bold" style={{ color: "#2F3A36" }}>
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-xl flex items-center justify-center hover:opacity-70"
            style={{ color: "#7A8580" }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <p
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-xs"
              style={{ backgroundColor: "#FBEAE7", color: "#C25B4A", border: "1px solid #F1D4CD" }}
            >
              {error}
            </p>
          )}

          {loading ? (
            <p className="text-sm text-center py-6" style={{ color: "#A8B0AB" }}>
              جارٍ التحميل...
            </p>
          ) : rows.length === 0 ? (
            <p
              className="text-xs text-center py-6 rounded-2xl"
              style={{ backgroundColor: "#FCFAF4", color: "#A8B0AB", border: "1px dashed #E2DCCC" }}
            >
              لا توجد مرفقات حتى الآن
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {rows.map((row) => (
                <div
                  key={row.attachmentId}
                  className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                  style={{ backgroundColor: "#FCFAF4", border: "1px solid #F3EFE3" }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText size={16} style={{ color: "#4C8577" }} className="shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate" style={{ color: "#2F3A36" }}>
                        {row.originalName}
                      </p>
                      <p className="text-[11px]" style={{ color: "#A8B0AB" }}>
                        {row.mimeType} · {Math.max(1, Math.round(row.size / 1024))} KB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload(row)}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium shrink-0 hover:opacity-80"
                    style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
                  >
                    <Download size={13} />
                    تحميل
                  </button>
                </div>
              ))}
            </div>
          )}

          {owner.canUpload && (
            <div
              className="rounded-2xl p-4 space-y-3"
              style={{ backgroundColor: "#F4F8F7", border: "1px solid #E2ECE8" }}
            >
              <p className="text-xs font-semibold" style={{ color: "#2F3A36" }}>
                رفع مرفق جديد
              </p>
              <p className="text-[11px]" style={{ color: "#7A8580" }}>
                الأنواع المسموحة: PNG / JPEG / WebP / PDF (بحد أقصى 5MB في الإعداد الافتراضي).
              </p>
              <input
                aria-label="ملف المرفق"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-xs"
              />
              <button
                type="button"
                disabled={!file || busy}
                onClick={handleUpload}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: "#4C8577" }}
              >
                <Upload size={14} />
                {busy ? "جارٍ الرفع..." : "رفع المرفق"}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl py-2.5 text-sm font-semibold"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2DCCC", color: "#4A5551" }}
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
