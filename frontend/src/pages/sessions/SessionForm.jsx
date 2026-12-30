import { useEffect, useState } from "react";
import { X, CalendarClock } from "lucide-react";
import { useClasses } from "../../context/ClassesContext";
import { useSubjects } from "../../context/SubjectsContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const clock = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const minute = (value) => { const [hour, min] = value.split(":").map(Number); return hour * 60 + min; };
const subjectKey = (row) => JSON.stringify([row.subjectName, row.level, row.semester]);
export default function SessionForm({ initialData, onClose, onSave }) {
  const { classesList } = useClasses();
  const { subjectsList } = useSubjects();
  const { showError } = useToast();
  const [teachers, setTeachers] = useState([]);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    classId: initialData?.classId || "", teacherId: initialData?.teacherId || "",
    subjectKey: initialData ? JSON.stringify([initialData.subjectName, initialData.subjectLevel, initialData.semester]) : "",
    weekday: initialData?.weekday ?? "", start: initialData ? clock(initialData.startMinute) : "08:00",
    end: initialData ? clock(initialData.endMinute) : "08:45", room: initialData?.room || "",
  });
  useEffect(() => {
    let active = true;
    api.get("/teacher-options")
      .then((rows) => { if (active) setTeachers(Array.isArray(rows) ? rows : []); })
      .catch((err) => { if (active) showError(err.message || "تعذر تحميل قائمة المعلمات"); });
    return () => { active = false; };
  }, [showError]);
  const selectedClass = classesList.find((row) => Number(row.classId) === Number(form.classId));
  const eligible = subjectsList.filter((row) => row.status === "Active" && selectedClass && row.level === selectedClass.level);
  const change = (key) => (event) => { setFormError(""); setForm((old) => ({ ...old, [key]: event.target.value })); };
  const submit = (event) => {
    event.preventDefault();
    const subject = subjectsList.find((row) => subjectKey(row) === form.subjectKey);
    if (!selectedClass || !subject || !form.teacherId || form.weekday === "") {
      setFormError("يرجى تعبئة جميع الحقول الإلزامية.");
      return;
    }
    if (minute(form.end) <= minute(form.start)) {
      setFormError("وقت نهاية الحصة يجب أن يكون بعد وقت البداية.");
      return;
    }
    setFormError("");
    onSave({
      classId: selectedClass.classId, academicYearId: selectedClass.academicYearId,
      teacherId: Number(form.teacherId), subjectName: subject.subjectName,
      subjectLevel: subject.level, semester: subject.semester,
      weekday: Number(form.weekday), startMinute: minute(form.start),
      endMinute: minute(form.end), room: form.room,
    });
  };
  const field = "block w-full rounded-xl p-2.5 mt-1 text-sm border border-[#E2DCCC] bg-[#FCFAF4]";
  return <div dir="rtl" className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
    <form onSubmit={submit} className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
      <div className="flex justify-between"><h3 className="font-bold flex gap-2"><CalendarClock size={20} />حصة أسبوعية</h3>
        <button type="button" onClick={onClose}><X size={18} /></button></div>
      {formError && <p role="alert" className="rounded-xl p-2.5 text-xs bg-[#FBEAE7] text-[#C25B4A]">{formError}</p>}
      <label className="block text-sm">الصف *
        <select required className={field} value={form.classId} onChange={change("classId")}>
          <option value="">اختر صفًا</option>{classesList
            .filter((c) => c.status === "Active" || Number(c.classId) === Number(form.classId))
            .map((c) =>
            <option key={c.classId} value={c.classId}>{c.className} — {c.level}{c.status !== "Active" ? " (مؤرشف)" : ""}</option>)}
        </select>
      </label>
      <label className="block text-sm">المادة *
        <select required className={field} value={form.subjectKey} onChange={change("subjectKey")}>
          <option value="">اختر مادة</option>{eligible.map((s) =>
            <option key={subjectKey(s)} value={subjectKey(s)}>{s.subjectName} — {s.semester}</option>)}
        </select>
      </label>
      <label className="block text-sm">المعلمة *
        <select required className={field} value={form.teacherId} onChange={change("teacherId")}>
          <option value="">اختر معلمة</option>{teachers.map((t) =>
            <option key={t.personId} value={t.personId}>{t.name}</option>)}
        </select>
      </label>
      <label className="block text-sm">يوم الأسبوع *
        <select required className={field} value={form.weekday} onChange={change("weekday")}>
          <option value="">اختر يومًا</option>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">من<input required type="time" className={field} value={form.start} onChange={change("start")} /></label>
        <label className="text-sm">إلى<input required type="time" className={field} value={form.end} onChange={change("end")} /></label>
      </div>
      <label className="block text-sm">الغرفة<input className={field} value={form.room} onChange={change("room")} /></label>
      <div className="flex gap-3"><button type="submit" className="rounded-xl bg-[#4C8577] text-white px-4 py-2">حفظ الحصة</button>
        <button type="button" onClick={onClose}>إلغاء</button></div>
    </form>
  </div>;
}
