import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import { api } from "../services/api";
import { useUser } from "../context/UserContext";
import { useToast } from "../context/ToastContext";
import { useAttendance } from "../context/AttendanceContext";
import { useTeachers } from "../context/TeachersContext";
import DatePicker from "../components/DatePicker";

const field = "block w-full mt-1 rounded-xl border border-[#E2DCCC] bg-[#FCFAF4] px-3 py-2 text-sm";
const now = () => new Date().toISOString().slice(0, 10);
const card = { backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" };
function Shell({ page, title, description, onNavigate, onLogout, children }) {
  return <DashboardLayout activePage={page} onNavigate={onNavigate} onLogout={onLogout} pageTitle={title}>
    <div dir="rtl" className="space-y-5 max-w-4xl">
      <div className="rounded-3xl p-6" style={{ backgroundColor: "#F4F8F7", border: "1px solid #E2ECE8" }}>
        <h2 className="font-bold text-lg">{title}</h2><p className="text-xs text-[#7A8580] mt-1">{description}</p>
      </div>{children}
    </div>
  </DashboardLayout>;
}
export function AcademicPage({ onNavigate, onLogout }) {
  const { showError, showSuccess } = useToast();
  const [years, setYears] = useState([]);
  const [terms, setTerms] = useState([]);
  const [year, setYear] = useState({ yearName: "", startDate: "", endDate: "" });
  const [term, setTerm] = useState({ academicYearId: "", semester: "", startDate: "", endDate: "" });
  const [yearId, setYearId] = useState("");
  const [calendar, setCalendar] = useState([]);
  const [date, setDate] = useState("");
  const [schoolDay, setSchoolDay] = useState(true);
  const [reason, setReason] = useState("");
  const refresh = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api.get("/academic-years"), api.get("/academic-terms")]);
      setYears(a || []); setTerms(b || []);
    } catch (err) { showError(err.message); }
  }, [showError]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!yearId) { setCalendar([]); return; }
    api.get(`/calendar/${yearId}`).then(setCalendar).catch((err) => showError(err.message));
  }, [yearId, showError]);
  const save = async (event, path, payload) => {
    event.preventDefault();
    try {
      await api.post(path, payload);
      await refresh();
      showSuccess("تم الحفظ على الخادم");
    } catch (err) { showError(err.message); }
  };
  const saveDay = async (event) => {
    event.preventDefault();
    try {
      await api.put(`/calendar/${yearId}`, { entries: [{ calendarDate: date, isSchoolDay: schoolDay, reason }] });
      setCalendar(await api.get(`/calendar/${yearId}`));
      showSuccess("تم حفظ التقويم");
    } catch (err) { showError(err.message); }
  };
  return <Shell page="academic" title="السنة الدراسية والتقويم"
    description="السنوات والفصول وأيام الدوام محفوظة في قاعدة النظام" onNavigate={onNavigate} onLogout={onLogout}>
    <div className="grid md:grid-cols-2 gap-4">
      <form className="rounded-2xl p-5 space-y-3" style={card}
        onSubmit={(e) => save(e, "/academic-years", year)}>
        <h3 className="font-bold">إضافة سنة دراسية</h3>
        <label className="text-sm">الاسم<input required className={field} value={year.yearName}
          onChange={(e) => setYear({ ...year, yearName: e.target.value })} /></label>
        <label className="text-sm">من<DatePicker required className={field} value={year.startDate}
          onChange={(value) => setYear({ ...year, startDate: value })} /></label>
        <label className="text-sm">إلى<DatePicker required className={field} value={year.endDate}
          onChange={(value) => setYear({ ...year, endDate: value })} /></label>
        <button className="bg-[#4C8577] text-white rounded-xl px-4 py-2">إضافة السنة</button>
      </form>
      <form className="rounded-2xl p-5 space-y-3" style={card}
        onSubmit={(e) => save(e, "/academic-terms", { ...term, academicYearId: Number(term.academicYearId) })}>
        <h3 className="font-bold">إضافة فصل دراسي</h3>
        <label className="text-sm">السنة<select required className={field} value={term.academicYearId}
          onChange={(e) => setTerm({ ...term, academicYearId: e.target.value })}>
          <option value="">اختر سنة</option>{years.map((y) => <option key={y.academicYearId}
            value={y.academicYearId}>{y.yearName}</option>)}</select></label>
        <label className="text-sm">الفصل
          <select required className={field} value={term.semester}
            onChange={(e) => setTerm({ ...term, semester: e.target.value })}>
            <option value="">اختر الفصل</option>
            <option value="1">الفصل الأول (1)</option>
            <option value="2">الفصل الثاني (2)</option>
          </select>
        </label>
        <label className="text-sm">من<DatePicker required className={field} value={term.startDate}
          onChange={(value) => setTerm({ ...term, startDate: value })} /></label>
        <label className="text-sm">إلى<DatePicker required className={field} value={term.endDate}
          onChange={(value) => setTerm({ ...term, endDate: value })} /></label>
        <button className="bg-[#4C8577] text-white rounded-xl px-4 py-2">إضافة الفصل</button>
      </form>
    </div>
    <div className="rounded-2xl p-5 space-y-3" style={card}>
      <h3 className="font-bold">السنوات والفصول</h3>
      {years.map((y) => <p key={y.academicYearId} className="text-sm">{y.yearName} — {y.startDate} إلى {y.endDate}</p>)}
      {terms.map((t) => <p key={`${t.academicYearId}:${t.semester}`} className="text-sm text-[#7A8580]">
        {t.semester} — {t.startDate} إلى {t.endDate}</p>)}
    </div>
    <form className="rounded-2xl p-5 space-y-3" style={card} onSubmit={saveDay}>
      <h3 className="font-bold">يوم في التقويم</h3>
      <select required className={field} value={yearId} onChange={(e) => setYearId(e.target.value)}>
        <option value="">اختر سنة</option>{years.map((y) => <option key={y.academicYearId} value={y.academicYearId}>{y.yearName}</option>)}
      </select>
      <DatePicker required className={field} value={date} onChange={setDate} />
      <select className={field} value={String(schoolDay)} onChange={(e) => setSchoolDay(e.target.value === "true")}>
        <option value="true">يوم دوام</option><option value="false">عطلة</option>
      </select>
      <input className={field} placeholder="سبب / وصف" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="bg-[#4C8577] text-white rounded-xl px-4 py-2">حفظ اليوم</button>
      <div className="grid sm:grid-cols-2 gap-2">{calendar.map((d) => <p key={d.calendarDate}
        className="text-xs p-2 bg-[#FCFAF4] rounded-lg">{d.calendarDate} — {d.isSchoolDay ? "دوام" : "عطلة"} {d.reason || ""}</p>)}</div>
    </form>
  </Shell>;
}
export function TeacherAttendancePage({ onNavigate, onLogout }) {
  const { user } = useUser();
  const { teacherRecords, recordTeacherAttendance } = useAttendance();
  const { teachersList, refreshTeachers } = useTeachers();
  useEffect(() => { refreshTeachers(); }, [refreshTeachers]);
  const [teacherId, setTeacherId] = useState("");
  const [date, setDate] = useState(now());
  const [status, setStatus] = useState("present");
  const [excuse, setExcuse] = useState("");
  return <Shell page="teacher-attendance" title="حضور المعلمات" description="المدير يسجل؛ المعلمة تشاهد سجلاتها فقط"
    onNavigate={onNavigate} onLogout={onLogout}>
    {user?.roleType === "admin" && <form className="rounded-2xl p-5 grid sm:grid-cols-4 gap-3 items-end" style={card}
      onSubmit={async (e) => {
        e.preventDefault();
        const res = await recordTeacherAttendance(teacherId, date, status, excuse);
        if (res?.success) setExcuse("");
      }}>
      <label className="text-sm">المعلمة<select required className={field} value={teacherId}
        onChange={(e) => setTeacherId(e.target.value)}><option value="">اختر</option>
        {teachersList.map((t) => <option key={t.PersonID} value={t.PersonID}>{t.name}</option>)}</select></label>
      <label className="text-sm">التاريخ<DatePicker required className={field} value={date} onChange={setDate} /></label>
      <label className="text-sm">الحالة<select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="present">حاضر</option><option value="absent">غائب بدون عذر</option><option value="excused">غائب بعذر</option></select></label>
      <button className="bg-[#4C8577] text-white rounded-xl px-4 py-2">حفظ</button>
      {status === "excused" && <label className="text-sm sm:col-span-4">تفاصيل العذر *
        <input required className={field} placeholder="اذكر سبب الغياب بعذر" value={excuse} onChange={(e) => setExcuse(e.target.value)} /></label>}
    </form>}
    <div className="rounded-2xl p-5 space-y-2" style={card}>
      {teacherRecords.length === 0 && <p className="text-sm text-[#7A8580]">لا توجد سجلات حضور مسجلة.</p>}
      {teacherRecords.map((record) => <p key={record.id || `${record.teacherId}:${record.date}`} className="text-sm border-b py-2">
        {record.date} — {record.status === "present" ? "حاضر" : record.status === "excused" ? "غائب بعذر" : "غائب بدون عذر"}
        {record.excuse ? ` (${record.excuse})` : ""}
        {user?.roleType === "admin" && ` — ${teachersList.find((t) => t.PersonID === record.teacherId)?.name || record.teacherId}`}
      </p>)}
    </div>
  </Shell>;
}
export function AuditPage({ onNavigate, onLogout }) {
  const [rows, setRows] = useState([]);
  const { showError } = useToast();
  useEffect(() => {
    api.get("/audit").then((list) => setRows(list || [])).catch((err) => showError(err.message));
  }, [showError]);
  return <Shell page="audit" title="سجل العمليات" description="يعرض الخادم العمليات المخوّلة لهذا الدور فقط"
    onNavigate={onNavigate} onLogout={onLogout}>
    <div className="rounded-2xl p-5 space-y-2" style={card}>
      {rows.map((row) => <p className="border-b py-2 text-sm" key={row.auditId}>
        {row.occurredAt} — {row.entityType} — {row.action} — #{row.entityId}</p>)}
    </div>
  </Shell>;
}
