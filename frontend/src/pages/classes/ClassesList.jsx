import { useEffect, useState } from "react";
import { BookOpen, Plus, Pencil, Users, Shuffle, UserRound, Printer } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useClasses } from "../../context/ClassesContext";
import { useChildren } from "../../context/ChildrenContext";
import { useUser } from "../../context/UserContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import DatePicker from "../../components/DatePicker";
import { strings as S } from "../../constants/strings";

const today = () => new Date().toISOString().slice(0, 10);
const input = "w-full border border-[#E2DCCC] bg-[#FCFAF4] rounded-xl px-3 py-2 text-sm mt-1";
export default function ClassesList({ onNavigate, onLogout }) {
  const { user } = useUser();
  const canWrite = ["admin", "secretary"].includes(user?.roleType);
  const { classesList, addClass, updateClass, deleteClass, placeChild, refresh } = useClasses();
  const { childrenList, refreshChildren } = useChildren();
  const { showError, showSuccess } = useToast();
  const [years, setYears] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ className: "", level: "KG1", capacity: 20, academicYearId: "" });
  const [selected, setSelected] = useState(null);
  const [childId, setChildId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(today());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([api.get("/academic-years"), api.get("/teacher-options")])
      .then(([yearRows, teacherRows]) => {
        if (active) { setYears(yearRows || []); setTeachers(teacherRows || []); }
      }).catch((err) => showError(err.message));
    return () => { active = false; };
  }, [showError]);
  const openEditor = (row) => {
    setEditing(row || {});
    setForm(row ? { ...row } : { className: "", level: "KG1", capacity: 20,
      academicYearId: years.find((y) => y.status === "Active")?.academicYearId || "" });
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    const payload = { ...form, name: form.className, capacity: Number(form.capacity),
      academicYearId: Number(form.academicYearId) };
    const result = editing?.classId ? await updateClass(editing.classId, payload) : await addClass(payload);
    setBusy(false);
    if (result.success) setEditing(null);
  };
  const assignTeacher = async () => {
    if (!teacherId || !selected) return;
    setBusy(true);
    try {
      await api.post(`/classes/${selected.classId}/homeroom`, {
        teacherId: Number(teacherId), assignedFrom: effectiveDate,
      });
      await refresh();
      showSuccess("تم تحديث المعلمة المسؤولة");
    } catch (err) { showError(err.message); }
    finally { setBusy(false); }
  };
  const distribute = async () => {
    if (!childId || !selected) return;
    setBusy(true);
    const result = await placeChild(childId, selected.classId);
    if (result.success) await refreshChildren();
    setBusy(false);
  };
  const current = selected && classesList.find((c) => c.classId === selected.classId);
  return <DashboardLayout activePage="classes" onNavigate={onNavigate} onLogout={onLogout}
    pageTitle={S.common.classes}>
    <div dir="rtl" className="space-y-5">
      <header className="rounded-3xl p-6 flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: "#F4F8F7", border: "1px solid #E2ECE8" }}>
        <div className="flex items-center gap-3">
          <BookOpen size={25} color="#4C8577" />
          <div><h2 className="font-bold text-lg">الصفوف والتوزيع</h2>
            <p className="text-xs text-[#7A8580]">الصف والشعبة كيان واحد؛ السعة والتعيين والتسجيل محفوظة في الخادم.</p></div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => window.print()} className="no-print border border-[#4C8577] rounded-xl px-4 py-2 text-sm">
            <Printer size={16} className="inline ml-1" />طباعة</button>
          {canWrite && <button onClick={() => openEditor(null)} className="bg-[#4C8577] text-white rounded-xl px-4 py-2 text-sm">
            <Plus size={16} className="inline ml-1" />إضافة صف</button>}
        </div>
      </header>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {classesList.map((row) => <div key={row.classId} className="bg-white rounded-2xl p-5"
          style={{ border: "1px solid #EDE7D9" }}>
          <div className="flex justify-between gap-3">
            <h3 className="font-bold text-[#2F3A36]">{row.className}</h3>
            <span className="text-xs text-[#7A8580]">{row.status === "Active" ? "نشط" : "مؤرشف"}</span>
          </div>
          <p className="text-sm mt-3 text-[#7A8580]">{row.level} · {row.childCount} / {row.capacity}</p>
          <p className="text-sm mt-2 text-[#4A5551]"><UserRound size={14} className="inline ml-1" />
            {row.teacherName || "لا توجد معلمة مسؤولة"}</p>
          <div className="flex gap-2 mt-4">
            <button className="text-[#4C8577] text-sm" onClick={() => setSelected(row)}>
              <Users size={15} className="inline ml-1" />الأطفال والتوزيع</button>
            {canWrite && row.status === "Active" && <button className="text-[#4C8577] text-sm"
              onClick={() => openEditor(row)}><Pencil size={15} className="inline ml-1" />تعديل</button>}
            {canWrite && row.status === "Active" && <button className="text-[#C25B4A] text-sm"
              onClick={async () => {
                if (!window.confirm("أرشفة هذا الصف؟ لا يمكن أرشفة صف به تسجيلات فعالة.")) return;
                const result = await deleteClass(row.classId);
                if (result.success) setSelected(null);
              }}>أرشفة</button>}
          </div>
        </div>)}
      </div>
      {current && <section className="bg-white rounded-2xl p-5 space-y-4" style={{ border: "1px solid #EDE7D9" }}>
        <div className="flex justify-between"><h3 className="font-bold">أطفال {current.className}</h3>
          <button onClick={() => setSelected(null)}>إغلاق</button></div>
        <ul className="grid sm:grid-cols-2 gap-2 text-sm">{childrenList.filter((c) => c.classId === current.classId)
          .map((child) => <li key={child.id} className="p-2 bg-[#FCFAF4] rounded-lg">{child.name}</li>)}</ul>
        {canWrite && current.status === "Active" && <>
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <label className="text-sm">طفل غير موزع أو من صف آخر
              <select className={input} value={childId} onChange={(e) => setChildId(e.target.value)}>
                <option value="">اختر طفلًا</option>{childrenList.filter((c) => c.status === "نشط" && c.classId !== current.classId)
                  .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
            <button disabled={busy || !childId} onClick={distribute}
              className="bg-[#4C8577] text-white rounded-xl px-4 py-2 disabled:opacity-50">
              <Shuffle size={16} className="inline ml-1" />توزيع / نقل</button>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <label className="text-sm">المعلمة المسؤولة
              <select className={input} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                <option value="">اختر معلمة</option>{teachers.map((t) => <option key={t.personId} value={t.personId}>{t.name}</option>)}
              </select></label>
            <label className="text-sm">من تاريخ
              <DatePicker className={input} value={effectiveDate} onChange={setEffectiveDate} />
            </label>
            <button disabled={busy || !teacherId} onClick={assignTeacher}
              className="bg-[#4C8577] text-white rounded-xl px-4 py-2 disabled:opacity-50">تعيين مسؤولة الصف</button>
          </div>
        </>}
      </section>}
      {editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <form onSubmit={save} className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4">
          <h3 className="font-bold">{editing.classId ? "تعديل الصف" : "إضافة صف"}</h3>
          <label className="block text-sm">اسم الصف *<input required className={input} value={form.className}
            onChange={(e) => setForm({ ...form, className: e.target.value })} /></label>
          <label className="block text-sm">السنة الدراسية *
            <select required disabled={!!editing.classId} className={input} value={form.academicYearId}
              onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}>
              <option value="">اختر سنة</option>{years.filter((y) => y.status === "Active").map((y) =>
                <option key={y.academicYearId} value={y.academicYearId}>{y.yearName}</option>)}
            </select></label>
          <label className="block text-sm">المستوى *
            <select className={input} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
              <option value="KG1">KG1</option><option value="KG2">KG2</option>
            </select></label>
          <label className="block text-sm">السعة *<input required type="number" min="1" className={input} value={form.capacity}
            onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label>
          <div className="flex gap-3"><button disabled={busy} className="bg-[#4C8577] text-white rounded-xl px-4 py-2">حفظ</button>
            <button type="button" onClick={() => setEditing(null)}>إلغاء</button></div>
        </form></div>}
    </div>
  </DashboardLayout>;
}
