import { useCallback, useEffect, useState } from "react";
import { HeartPulse, Pencil, X, Save, AlertTriangle, Syringe, ShieldAlert } from "lucide-react";
import { api } from "../services/api";
import { useToast } from "../context/ToastContext";

const DECLARATIONS = [
  { value: "Provided", label: "تم تعبئة الحالات الصحية" },
  { value: "None", label: "لا توجد حالات صحية" },
  { value: "Unknown", label: "غير معروف" },
];

const parseLines = (text, key, extra = {}) =>
  String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((value) => ({ [key]: value, ...extra }));

export default function HealthRecordModal({ child, editable = false, onClose }) {
  const { showSuccess, showError } = useToast();
  const childId = child?.personId || child?.id;
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    declaration: "Unknown",
    careNotes: "",
    generalNotes: "",
    surgeryDetails: "",
    medicineDetails: "",
    specialNeeds: "",
    allergyNames: "",
    diseaseNames: "",
    vaccineNames: "",
  });

  const hydrateForm = (data) => ({
    declaration: data?.declaration || "Unknown",
    careNotes: data?.careNotes || "",
    generalNotes: data?.generalNotes || "",
    surgeryDetails: data?.surgeryDetails || "",
    medicineDetails: data?.medicineDetails || "",
    specialNeeds: data?.specialNeeds || "",
    allergyNames: (data?.allergies || []).map((a) => a.allergyName).join("\n"),
    diseaseNames: (data?.diseases || []).map((d) => d.diseaseName).join("\n"),
    vaccineNames: (data?.vaccinations || []).map((v) => v.vaccineName).join("\n"),
  });

  const load = useCallback(async () => {
    if (!childId) return;
    setLoading(true);
    setError("");
    try {
      const data = await api.get(`/children/${childId}/health`);
      setHealth(data);
      setForm(hydrateForm(data));
    } catch (err) {
      setError(err.message || "تعذر تحميل الملف الصحي");
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const preserve = (items, previous, key) =>
        items.map((item) => {
          const old = previous?.find((p) => p[key] === item[key]);
          if (!old) return item;
          const kept = { [key]: old[key] };
          if (old.details !== undefined) kept.details = old.details;
          if (old.severity !== undefined) kept.severity = old.severity;
          if (old.relevantToCare !== undefined) kept.relevantToCare = old.relevantToCare;
          if (old.vaccinationDate !== undefined) kept.vaccinationDate = old.vaccinationDate;
          return kept;
        });

      const payload = {
        declaration: form.declaration,
        careNotes: form.careNotes,
        generalNotes: form.generalNotes,
        surgeryDetails: form.surgeryDetails,
        medicineDetails: form.medicineDetails,
        specialNeeds: form.specialNeeds,
        allergies: preserve(parseLines(form.allergyNames, "allergyName"), health?.allergies, "allergyName"),
        diseases: preserve(
          parseLines(form.diseaseNames, "diseaseName", { relevantToCare: false }),
          health?.diseases,
          "diseaseName"
        ),
        vaccinations: preserve(parseLines(form.vaccineNames, "vaccineName"), health?.vaccinations, "vaccineName"),
      };
      await api.put(`/children/${childId}/health`, payload);
      showSuccess("تم حفظ الملف الصحي");
      setEditing(false);
      await load();
    } catch (err) {
      setError(err.message || "تعذر حفظ الملف الصحي");
      showError(err.message || "تعذر حفظ الملف الصحي");
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full rounded-xl py-2.5 px-3 text-sm outline-none mt-1";
  const inputStyle = { border: "1px solid #E2DCCC", backgroundColor: "#FCFAF4", color: "#2F3A36" };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-xl"
        style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}
      >
        <div
          className="px-6 py-4 flex items-center justify-between sticky top-0 z-10"
          style={{ backgroundColor: "#FCFAF4", borderBottom: "1px solid #EDE7D9" }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: "#FBEAE7", color: "#C25B4A" }}
            >
              <HeartPulse size={19} />
            </div>
            <div>
              <h3 className="text-base font-bold" style={{ color: "#2F3A36" }}>
                الملف الصحي — {child?.name || ""}
              </h3>
              <p className="text-[11px]" style={{ color: "#7A8580" }}>
                {editable ? "يمكن للإدارة عرض وتحديث الملف الصحي" : "للعرض فقط ضمن الصلاحيات الممنوحة"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:opacity-70"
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
            <p className="text-sm text-center py-8" style={{ color: "#A8B0AB" }}>
              جارٍ التحميل...
            </p>
          ) : !health ? (
            <p className="text-sm text-center py-8" style={{ color: "#A8B0AB" }}>
              لا يوجد سجل صحي مسجل لهذا الطفل.
            </p>
          ) : editing ? (
            <form onSubmit={handleSave} className="space-y-4">
              <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                الإقرار الصحي *
                <select
                  required
                  value={form.declaration}
                  onChange={(e) => setForm((p) => ({ ...p, declaration: e.target.value }))}
                  className={inputClass}
                  style={inputStyle}
                >
                  {DECLARATIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                  الحساسيات (سطر لكل حساسية)
                  <textarea
                    rows={3}
                    value={form.allergyNames}
                    onChange={(e) => setForm((p) => ({ ...p, allergyNames: e.target.value }))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </label>

                <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                  الأمراض (سطر لكل مرض)
                  <textarea
                    rows={3}
                    value={form.diseaseNames}
                    onChange={(e) => setForm((p) => ({ ...p, diseaseNames: e.target.value }))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </label>
              </div>

              <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                المطاعيم (سطر لكل مطعوم)
                <textarea
                  rows={2}
                  value={form.vaccineNames}
                  onChange={(e) => setForm((p) => ({ ...p, vaccineNames: e.target.value }))}
                  className={inputClass}
                  style={inputStyle}
                />
              </label>

              <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                تعليمات الرعاية اليومية (تظهر للمعلمة عند الحاجة)
                <textarea
                  rows={2}
                  value={form.careNotes}
                  onChange={(e) => setForm((p) => ({ ...p, careNotes: e.target.value }))}
                  className={inputClass}
                  style={inputStyle}
                />
              </label>

              <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                ملاحظات صحية عامة
                <textarea
                  rows={2}
                  value={form.generalNotes}
                  onChange={(e) => setForm((p) => ({ ...p, generalNotes: e.target.value }))}
                  className={inputClass}
                  style={inputStyle}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                  العمليات الجراحية
                  <textarea
                    rows={2}
                    value={form.surgeryDetails}
                    onChange={(e) => setForm((p) => ({ ...p, surgeryDetails: e.target.value }))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </label>

                <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                  الأدوية الحالية
                  <textarea
                    rows={2}
                    value={form.medicineDetails}
                    onChange={(e) => setForm((p) => ({ ...p, medicineDetails: e.target.value }))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </label>
              </div>

              <label className="block text-sm font-medium" style={{ color: "#2F3A36" }}>
                الاحتياجات الخاصة
                <textarea
                  rows={2}
                  value={form.specialNeeds}
                  onChange={(e) => setForm((p) => ({ ...p, specialNeeds: e.target.value }))}
                  className={inputClass}
                  style={inputStyle}
                />
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: "#4C8577" }}
                >
                  <Save size={15} />
                  {saving ? "جارٍ الحفظ..." : "حفظ التغييرات"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm(hydrateForm(health));
                    setEditing(false);
                  }}
                  className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
                  style={{ border: "1px solid #E2DCCC", color: "#4A5551" }}
                >
                  إلغاء
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {health.declaration && (
                <div
                  className="rounded-2xl p-4"
                  style={{ backgroundColor: "#F4F8F7", border: "1px solid #E2ECE8" }}
                >
                  <p className="text-[11px]" style={{ color: "#7A8580" }}>
                    الإقرار الصحي
                  </p>
                  <p className="text-sm font-bold mt-1" style={{ color: "#2F3A36" }}>
                    {DECLARATIONS.find((d) => d.value === health.declaration)?.label || health.declaration}
                  </p>
                </div>
              )}

              {health.careNotes && (
                <div
                  className="rounded-2xl p-4"
                  style={{ backgroundColor: "#FFF8F6", border: "1px solid #F3E2DE" }}
                >
                  <p className="text-xs font-bold flex items-center gap-1.5" style={{ color: "#C25B4A" }}>
                    <AlertTriangle size={14} />
                    تعليمات الرعاية
                  </p>
                  <p className="text-sm mt-1.5 leading-6" style={{ color: "#2F3A36" }}>
                    {health.careNotes}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl p-4" style={{ backgroundColor: "#FCFAF4", border: "1px solid #F3EFE3" }}>
                  <p className="text-xs font-bold flex items-center gap-1.5 mb-2" style={{ color: "#2F3A36" }}>
                    <ShieldAlert size={14} style={{ color: "#C25B4A" }} />
                    الحساسيات
                  </p>
                  {(health.allergies || []).length === 0 ? (
                    <p className="text-xs" style={{ color: "#A8B0AB" }}>
                      لا توجد حساسيات مسجلة
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs" style={{ color: "#4A5551" }}>
                      {health.allergies.map((a, idx) => (
                        <li key={a.allergyId || idx}>• {a.allergyName}{a.details ? ` — ${a.details}` : ""}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-2xl p-4" style={{ backgroundColor: "#FCFAF4", border: "1px solid #F3EFE3" }}>
                  <p className="text-xs font-bold flex items-center gap-1.5 mb-2" style={{ color: "#2F3A36" }}>
                    <HeartPulse size={14} style={{ color: "#4C8577" }} />
                    الأمراض
                  </p>
                  {(health.diseases || []).length === 0 ? (
                    <p className="text-xs" style={{ color: "#A8B0AB" }}>
                      لا توجد أمراض مسجلة
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs" style={{ color: "#4A5551" }}>
                      {health.diseases.map((d, idx) => (
                        <li key={d.diseaseId || idx}>• {d.diseaseName}{d.details ? ` — ${d.details}` : ""}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {health.vaccinations !== undefined && (
                <div className="rounded-2xl p-4" style={{ backgroundColor: "#FCFAF4", border: "1px solid #F3EFE3" }}>
                  <p className="text-xs font-bold flex items-center gap-1.5 mb-2" style={{ color: "#2F3A36" }}>
                    <Syringe size={14} style={{ color: "#4C8577" }} />
                    المطاعيم
                  </p>
                  {(health.vaccinations || []).length === 0 ? (
                    <p className="text-xs" style={{ color: "#A8B0AB" }}>
                      لا توجد مطاعيم مسجلة
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs" style={{ color: "#4A5551" }}>
                      {health.vaccinations.map((v, idx) => (
                        <li key={v.vaccinationId || idx}>
                          • {v.vaccineName}{v.vaccinationDate ? ` (${v.vaccinationDate})` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {(health.generalNotes || health.surgeryDetails || health.medicineDetails || health.specialNeeds) && (
                <div className="rounded-2xl p-4 space-y-2 text-xs" style={{ backgroundColor: "#FCFAF4", border: "1px solid #F3EFE3", color: "#4A5551" }}>
                  {health.generalNotes && <p><strong>ملاحظات عامة:</strong> {health.generalNotes}</p>}
                  {health.surgeryDetails && <p><strong>عمليات جراحية:</strong> {health.surgeryDetails}</p>}
                  {health.medicineDetails && <p><strong>الأدوية:</strong> {health.medicineDetails}</p>}
                  {health.specialNeeds && <p><strong>احتياجات خاصة:</strong> {health.specialNeeds}</p>}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                {editable && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white"
                    style={{ backgroundColor: "#4C8577" }}
                  >
                    <Pencil size={15} />
                    تعديل الملف الصحي
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
                  style={{ border: "1px solid #E2DCCC", color: "#4A5551" }}
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
