import { useState } from "react";
import { api } from "../services/api";
export default function Tracking({ onBack }) {
  const [id, setId] = useState(""), [token, setToken] = useState("");
  const [result, setResult] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return <div dir="rtl" className="min-h-screen flex items-center justify-center p-5" style={{ background: "#FBF7EF" }}>
    <form className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4 border" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(""); setResult(null);
      try { setResult(await api.post(`/registration-requests/${encodeURIComponent(id)}/track`, { trackingToken: token.trim() })); }
      catch (err) { setError(err.message); } finally { setBusy(false); }
    }}>
      <h1 className="font-bold">متابعة طلب التسجيل</h1>
      <input aria-label="رقم الطلب" className="w-full border rounded-xl p-3" required value={id} onChange={(e) => setId(e.target.value)} placeholder="رقم الطلب" />
      <input aria-label="رمز المتابعة الخاص" className="w-full border rounded-xl p-3" required value={token} onChange={(e) => setToken(e.target.value)} placeholder="رمز المتابعة الخاص" />
      <button disabled={busy} className="rounded-xl p-3 text-white" style={{ background: "#4C8577" }}>عرض النتيجة</button>
      <button type="button" onClick={onBack} className="p-3">عودة</button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {result && <div><p>{({ Pending: "قيد المراجعة", Approved: "تمت الموافقة", Rejected: "مرفوض" })[result.status]}</p><p>{result.rejectionReason}</p></div>}
    </form>
  </div>;
}
