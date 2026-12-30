import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, X, Pencil, Eye, Printer } from "lucide-react";
import DashboardLayout from "../layouts/DashboardLayout";
import { useUser } from "../context/UserContext";
import { useToast } from "../context/ToastContext";
import { api, getAuthToken } from "../services/api";
import { canOpen } from "./permissions";
import ChangePasswordModal from "../components/ChangePasswordModal";

const green = "#4C8577";
const card = { backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9", color: "#2F3A36" };
const inputStyle = { border: "1px solid #E2DCCC", backgroundColor: "#FCFAF4", color: "#2F3A36" };
const labels = {
  dashboard: "لوحة المعلومات", children: "الأطفال", parents: "أولياء الأمور", classes: "الصفوف",
  teachers: "المعلمات", users: "المستخدمون", subjects: "المواد", sessions: "الجدول الأسبوعي",
  attendance: "حضور الأطفال", "teacher-attendance": "حضور المعلمات", reports: "التقارير",
  notes: "الملاحظات", messages: "الرسائل", "admin-messages": "المراسلات الإدارية",
  "registration-requests": "طلبات التسجيل", academic: "السنة والفصول والتقويم",
  audit: "سجل العمليات", settings: "الإعدادات", profile: "الملف الشخصي"
};
const statusText = (v) => ({ Active: "نشط", Inactive: "غير نشط", Pending: "قيد المراجعة",
  Approved: "مقبول", Rejected: "مرفوض", Present: "حاضر", Absent: "غائب", Ended: "منتهٍ" })[v] || (v ?? "—");
const name = (p) => p?.name || [p?.firstName, p?.secondName, p?.thirdName, p?.lastName].filter(Boolean).join(" ");
const f = (key, label, type = "text", extra = {}) => ({ key, label, type, ...extra });
const optionsOf = (rows, key, label) => rows.map((r) => ({ value: r[key], label: typeof label === "function" ? label(r) : r[label] }));
const presentOptions = [{ value: "Present", label: "حاضر" }, { value: "Absent", label: "غائب" }];
const relationOptions = ["Father", "Mother", "Grandparent", "Other"].map((value, i) => ({ value, label: ["أب", "أم", "جد/جدة", "آخر"][i] }));
const healthDeclaration = [{ value: "Provided", label: "تم تعبئة الحالات" }, { value: "None", label: "لا توجد حالات" }, { value: "Unknown", label: "غير معروف" }];

function Button({ children, secondary, ...props }) {
  return <button type="button" {...props} className={`rounded-xl px-4 py-2.5 text-sm font-semibold inline-flex gap-2 items-center disabled:opacity-50 ${props.className || ""}`}
    style={secondary ? { background: "#F3EFE3", color: green } : { background: green, color: "white" }}>{children}</button>;
}
function Field({ field, value, onChange }) {
  const props = { id: `field-${field.key}`, required: !field.optional, disabled: field.disabled,
    className: "w-full rounded-xl py-2.5 px-3 text-sm outline-none", style: inputStyle };
  return <label className="block text-sm space-y-2" htmlFor={props.id}>
    <span>{field.label}{!field.optional && " *"}</span>
    {field.type === "select" ? <select {...props} value={value ?? ""} onChange={(e) => onChange(field.numeric ? Number(e.target.value) : e.target.value)}>
      <option value="">اختر</option>{field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select> : field.type === "checkbox" ? <input {...props} required={false} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> :
      field.type === "multi" ? <div className="flex flex-wrap gap-3">{field.options.map((o) => <label key={o.value} className="flex gap-2">
        <input type="checkbox" checked={(value || []).includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...(value || []), o.value] : (value || []).filter((v) => v !== o.value))} />{o.label}
      </label>)}</div> : field.type === "textarea" ? <textarea {...props} rows={3} value={value || ""} onChange={(e) => onChange(e.target.value)} /> :
        <input {...props} type={field.type} value={value ?? ""} min={field.min} onChange={(e) => onChange(field.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />}
  </label>;
}
function Editor({ title, fields, initial = {}, save, close }) {
  const [form, setForm] = useState(initial), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4" dir="rtl">
    <form className="rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-auto space-y-5" style={card}
      onSubmit={async (e) => {
        e.preventDefault(); if (busy) return; setBusy(true); setError("");
        try { await save(form); close(); } catch (err) { setError(err.message); } finally { setBusy(false); }
      }}>
      <div className="flex justify-between"><h2 className="font-bold text-lg">{title}</h2><button type="button" onClick={close} disabled={busy} aria-label="إغلاق"><X /></button></div>
      <div className="grid sm:grid-cols-2 gap-4">{fields.map((field) => <Field key={field.key} field={field} value={form[field.key]} onChange={(v) => setForm((prev) => ({ ...prev, [field.key]: v }))} />)}</div>
      {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ"}</Button>
      <Button secondary onClick={close} disabled={busy}>إلغاء</Button>
    </form>
  </div>;
}
function Grid({ rows, columns, actions }) {
  return <div className="rounded-2xl overflow-x-auto" style={card}><table className="w-full text-sm text-right">
    <thead style={{ background: "#FCFAF4" }}><tr>{columns.map(([key, label]) => <th key={key} className="p-4 font-semibold">{label}</th>)}{actions && <th className="p-4">الإجراءات</th>}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={row.personId || row.userId || row.requestId || row.sessionId || index} className="border-t border-[#F3EFE3]">
      {columns.map(([key, , render]) => <td key={key} className="p-4">{render ? render(row) : statusText(row[key])}</td>)}
      {actions && <td className="p-3"><div className="flex flex-wrap gap-2">{actions(row)}</div></td>}
    </tr>)}</tbody>
  </table>{!rows.length && <p className="p-8 text-center text-sm text-gray-500">لا توجد سجلات</p>}</div>;
}
function useResources(paths) {
  const signature = JSON.stringify(paths), [data, setData] = useState({}), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const entries = await Promise.all(JSON.parse(signature).map(async (path) => [path, await api.get(`/${path}`)]));
      setData(Object.fromEntries(entries));
    } catch (err) { setData({}); setError(err.message); } finally { setLoading(false); }
  }, [signature]);
  useEffect(() => { refresh(); }, [refresh]);
  return { data, loading, error, refresh };
}

const personFields = [f("nationalId", "رقم الهوية"), f("firstName", "الاسم الأول"), f("secondName", "الاسم الثاني", "text", { optional: true }),
  f("thirdName", "الاسم الثالث", "text", { optional: true }), f("lastName", "اسم العائلة"), f("phone", "الهاتف")];
const healthFields = [f("declaration", "الإقرار الصحي", "select", { options: healthDeclaration }),
  f("allergyNames", "الحساسيات — سطر لكل حساسية", "textarea", { optional: true }),
  f("diseaseNames", "الأمراض — سطر لكل مرض", "textarea", { optional: true }),
  f("vaccineNames", "المطاعيم المعروفة — سطر لكل مطعوم", "textarea", { optional: true }),
  f("careNotes", "تعليمات الرعاية المتاحة للمعلمة", "textarea", { optional: true }),
  f("generalNotes", "ملاحظات صحية خاصة", "textarea", { optional: true }),
  f("surgeryDetails", "العمليات الجراحية", "textarea", { optional: true }),
  f("medicineDetails", "الأدوية", "textarea", { optional: true }),
  f("specialNeeds", "الاحتياجات الخاصة", "textarea", { optional: true })];
const list = (text, key) => String(text || "").split("\n").map((s) => s.trim()).filter(Boolean).map((value) => ({ [key]: value }));
function healthBody(form, previous = {}) {
  const preserve = (items, old, key) => items.map((item) => old?.find((p) => p[key] === item[key]) || item);
  return { declaration: form.declaration, careNotes: form.careNotes, generalNotes: form.generalNotes,
    surgeryDetails: form.surgeryDetails, medicineDetails: form.medicineDetails, specialNeeds: form.specialNeeds,
    allergies: preserve(list(form.allergyNames, "allergyName"), previous.allergies, "allergyName"),
    diseases: preserve(list(form.diseaseNames, "diseaseName"), previous.diseases, "diseaseName"),
    vaccinations: preserve(list(form.vaccineNames, "vaccineName"), previous.vaccinations, "vaccineName") };
}
function Health({ child, close, editable }) {
  const { data, loading, error, refresh } = useResources([`children/${child.personId}/health`]);
  const [editing, setEditing] = useState(false), health = data[`children/${child.personId}/health`];
  if (editing && health) return <Editor title={`صحة ${child.name}`} fields={healthFields} initial={{
    ...health, allergyNames: health.allergies?.map((a) => a.allergyName).join("\n"),
    diseaseNames: health.diseases?.map((d) => d.diseaseName).join("\n"), vaccineNames: health.vaccinations?.map((v) => v.vaccineName).join("\n")
  }} close={() => setEditing(false)} save={async (form) => { await api.put(`/children/${child.personId}/health`, healthBody(form, health)); await refresh(); }} />;
  return <div className="fixed inset-0 bg-black/30 z-40 flex items-center justify-center p-5" dir="rtl">
    <div className="rounded-2xl p-6 max-w-2xl w-full max-h-[85vh] overflow-auto space-y-4" style={card}>
      <h2 className="font-bold">{child.name} — الملف الصحي</h2>
      {loading ? <p>جارٍ التحميل…</p> : error ? <p role="alert">{error}</p> : health && <>
        <p>{health.careNotes}</p>
        <p>{health.generalNotes}</p><p>{health.surgeryDetails}</p><p>{health.medicineDetails}</p><p>{health.specialNeeds}</p>
        <Grid rows={health.allergies || []} columns={[["allergyName", "الحساسية"], ["details", "التفاصيل"]]} />
        <Grid rows={health.diseases || []} columns={[["diseaseName", "المرض"], ["details", "التفاصيل"]]} />
        {health.vaccinations && <Grid rows={health.vaccinations} columns={[["vaccineName", "المطعوم"], ["vaccinationDate", "التاريخ"]]} />}
        {editable && <Button onClick={() => setEditing(true)}>تعديل الصحة</Button>}
      </>}
      <Button secondary onClick={close}>إغلاق</Button>
    </div>
  </div>;
}

function DomainPage({ page, role }) {
  const { user: currentUser } = useUser();
  const office = ["admin", "secretary"].includes(role), admin = role === "admin";
  const pathsByPage = {
    children: ["children", ...(office ? ["parents", "classes"] : [])],
    classes: ["classes", ...(office ? ["academic-years", "teacher-options"] : [])],
    parents: ["parents", "children"], teachers: ["teachers"], users: ["users"],
    subjects: ["subjects"], sessions: ["sessions", "classes", "subjects", ...(office ? ["teacher-options", "academic-terms"] : [])],
    attendance: ["attendance", "children"], "teacher-attendance": ["teacher-attendance", ...(admin ? ["teachers"] : [])],
    messages: ["messages", "contacts", "children"], "admin-messages": ["messages", "contacts", "children"],
    notes: ["notes", "contacts", "children"], "registration-requests": ["registration-requests", "classes"],
    audit: ["audit"], reports: ["reports"], dashboard: ["dashboard"]
  };
  const { data, loading, error, refresh } = useResources(pathsByPage[page] || []);
  const [editor, setEditor] = useState(null), [health, setHealth] = useState(null), [credentials, setCredentials] = useState(null);
  const [attachmentOwner, setAttachmentOwner] = useState(null);
  const { showSuccess, showError } = useToast();
  const action = async (fn) => {
    try { const result = await fn(); await refresh(); showSuccess("تم الحفظ"); return result; }
    catch (err) { showError(err.message); throw err; }
  };
  const select = (key, label, rows, id, display) => f(key, label, "select", { options: optionsOf(rows || [], id, display), numeric: true });
  const classes = data.classes || [], children = data.children || [];
  const childSelect = select("childId", "الطفل", children, "personId", "name");
  let rows = [], columns = [], add = null, actions = null;
  const open = (title, fields, save, initial = {}) => setEditor({ title, fields, save: (form) => action(() => save(form)), initial });
  if (page === "children") {
    rows = children;
    columns = [["name", "الاسم"], ["birthDate", "تاريخ الميلاد"], ["class", "الصف", (r) => r.class?.className || "غير موزع"], ["status", "الحالة"]];
    if (office) add = () => open("إضافة طفل وربطه وحفظ صحته", [
      ...personFields.filter((field) => field.key !== "phone"), f("birthDate", "تاريخ الميلاد", "date"),
      f("gender", "الجنس", "select", { options: [{ value: "Female", label: "أنثى" }, { value: "Male", label: "ذكر" }] }),
      select("guardianId", "ولي الأمر", data.parents, "personId", (g) => name(g.person)),
      select("classId", "الصف", classes, "classId", "className"),
      f("relationType", "صلة القرابة", "select", { options: relationOptions }),
      ...healthFields
    ], async (form) => {
      const { declaration, allergyNames, diseaseNames, vaccineNames, careNotes, generalNotes, surgeryDetails, medicineDetails, specialNeeds, ...child } = form;
      return api.post("/children", { ...child, health: healthBody(form) });
    });
    actions = (row) => <>
      <Button secondary onClick={() => setHealth(row)}><Eye size={15} />الصحة</Button>
      {office && <>
        <Button secondary onClick={() => open("تعديل بيانات الطفل", [f("firstName", "الاسم الأول"), f("lastName", "اسم العائلة"), f("address", "العنوان", "text", { optional: true })],
          (form) => api.put(`/children/${row.personId}`, form),
          { firstName: row.firstName, lastName: row.lastName, address: row.address || "" })}><Pencil size={15} /></Button>
        <Button secondary onClick={() => open("تسجيل / نقل الطفل", [select("classId", "الصف", classes, "classId", "className"), f("enrollmentDate", "تاريخ التسجيل / النقل", "date")],
          (form) => api.post(`/children/${row.personId}/enrollment`, { ...form, transfer: !!row.enrollment }))}>توزيع / نقل</Button>
        <Button secondary onClick={() => open("أرشفة الطفل مع حفظ التاريخ", [f("confirm", "أؤكد أرشفة الطفل", "checkbox")],
          async (form) => { if (!form.confirm) throw new Error("يرجى التأكيد"); return api.put(`/children/${row.personId}/status`, { status: "Inactive" }); })}>أرشفة</Button>
      </>}
    </>;
  } else if (page === "classes") {
    rows = classes; columns = [["className", "الصف"], ["level", "المستوى"], ["capacity", "السعة"], ["academicYearId", "السنة"]];
    const fields = [select("academicYearId", "السنة", data["academic-years"], "academicYearId", "yearName"),
      f("className", "اسم الصف"), f("level", "المستوى"), f("capacity", "السعة", "number", { min: 1 })];
    if (office) {
      add = () => open("إضافة صف", fields, (form) => api.post("/classes", form));
      actions = (row) => <>
        <Button secondary onClick={() => open("تعديل الصف", fields, (form) => api.put(`/classes/${row.classId}`, form),
          { academicYearId: row.academicYearId, className: row.className, level: row.level, capacity: row.capacity })}>تعديل</Button>
        <Button secondary onClick={() => open("المعلمة المسؤولة", [select("teacherId", "المعلمة", data["teacher-options"], "personId", "name"), f("assignedFrom", "بداية التكليف", "date")],
          (form) => api.post(`/classes/${row.classId}/homeroom`, form))}>تكليف المسؤولة</Button>
      </>;
    }
  } else if (page === "parents") {
    rows = data.parents || []; columns = [["person", "الاسم", (g) => name(g.person)], ["phone", "الهاتف", (g) => g.person?.phone], ["status", "الحالة"]];
    add = () => open("إضافة / إعادة استخدام ولي أمر", [...personFields, f("emergencyPhone", "هاتف الطوارئ"),
      f("email", "البريد", "email", { optional: true }), f("identityVerified", "تحققت الإدارة من هوية الولي", "checkbox")],
    async (form) => { const result = await api.post("/parents", form); if (result.credentials) setCredentials(result.credentials); return result; });
    actions = (row) => <Button secondary onClick={() => open("ربط طفل بولي أمر", [childSelect,
      f("relationType", "صلة القرابة", "select", { options: relationOptions }), f("identityVerified", "تم التحقق من الهوية", "checkbox")],
    (form) => api.post(`/parents/${row.personId}/children`, form))}>ربط طفل</Button>;
  } else if (page === "users") {
    rows = data.users || []; columns = [["fullName", "الاسم"], ["email", "البريد"], ["roles", "الأدوار", (r) => r.roles.join(" / ")], ["status", "الحالة"]];
    add = () => open("إنشاء حساب", [...personFields, f("username", "اسم الدخول"), f("email", "البريد", "email"),
      f("roles", "الأدوار", "multi", { options: ["admin", "secretary", "teacher", "parent"].map((value) => ({ value, label: value })) }),
      f("qualification", "مؤهل المعلمة", "text", { optional: true }), f("emergencyPhone", "هاتف طوارئ ولي الأمر", "text", { optional: true }),
      f("personId", "رقم شخص بالغ موجود — اختياري لإعادة الاستخدام", "number", { optional: true })],
    async (form) => { const result = await api.post("/users", form); setCredentials(result); return result; });
    actions = (row) => <>
      <Button secondary onClick={() => action(() => api.put(`/users/${row.userId}/status`, { status: row.status === "Active" ? "Inactive" : "Active" })).catch(() => {})}>
        {row.status === "Active" ? "تعطيل الحساب" : "تفعيل الحساب"}</Button>
      <Button secondary onClick={() => open("تعديل الأدوار مع حفظ التاريخ", [f("roles", "الأدوار الفعالة", "multi",
        { options: ["admin", "secretary", "teacher", "parent"].map((value) => ({ value, label: value })) })],
      (form) => api.put(`/users/${row.userId}/roles`, form), { roles: row.roles })}>الأدوار</Button>
    </>;
  } else if (page === "teachers") {
    rows = data.teachers || []; columns = [["person", "الاسم", (r) => name(r.person)], ["qualification", "المؤهل"], ["specialization", "التخصص"], ["status", "الحالة"]];
    actions = (row) => <Button secondary onClick={() => open("تعديل الملف الوظيفي", [f("qualification", "المؤهل"), f("specialization", "التخصص", "text", { optional: true })],
      (form) => api.put(`/teachers/${row.personId}`, form), { qualification: row.qualification, specialization: row.specialization || "" })}>تعديل</Button>;
  } else if (page === "subjects") {
    rows = data.subjects || []; columns = [["subjectName", "المادة"], ["level", "المستوى"], ["semester", "الفصل"]];
    if (office) add = () => open("إضافة مادة بمفتاح مركب", [f("subjectName", "المادة"), f("level", "المستوى"), f("semester", "الفصل")], (form) => api.post("/subjects", form));
  } else if (page === "sessions") {
    rows = data.sessions || [];
    const clock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
    const weekdays = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    columns = [["weekday", "اليوم", (r) => weekdays[r.weekday]], ["subjectName", "المادة"],
      ["classId", "الصف", (r) => classes.find((c) => c.classId === r.classId)?.className || r.classId],
      ["startMinute", "الوقت", (r) => `${clock(r.startMinute)} — ${clock(r.endMinute)}`], ["semester", "الفصل"]];
    const fields = [select("classId", "الصف", classes, "classId", "className"),
      select("teacherId", "المعلمة", data["teacher-options"], "personId", "name"),
      f("subject", "المادة / المستوى / الفصل", "select", { options: (data.subjects || []).map((s) => ({ value: JSON.stringify([s.subjectName, s.level, s.semester]), label: `${s.subjectName} / ${s.level} / ${s.semester}` })) }),
      f("weekday", "اليوم", "select", { numeric: true, options: weekdays.map((label, value) => ({ label, value })) }),
      f("start", "بداية الحصة", "time"), f("end", "نهاية الحصة", "time")];
    const save = (id) => (form) => {
      const [subjectName, subjectLevel, semester] = JSON.parse(form.subject);
      const minutes = (text) => { const [h, m] = text.split(":").map(Number); return h * 60 + m; };
      const payload = { classId: form.classId, teacherId: form.teacherId, subjectName, subjectLevel, semester,
        academicYearId: classes.find((c) => c.classId === form.classId)?.academicYearId, weekday: form.weekday,
        startMinute: minutes(form.start), endMinute: minutes(form.end) };
      return id ? api.put(`/sessions/${id}`, payload) : api.post("/sessions", payload);
    };
    if (office) {
      add = () => open("إضافة حصة أسبوعية", fields, save());
      actions = (row) => <Button secondary onClick={() => open("تعديل الحصة", fields, save(row.sessionId),
        { classId: row.classId, teacherId: row.teacherId, subject: JSON.stringify([row.subjectName, row.subjectLevel, row.semester]),
          weekday: row.weekday, start: clock(row.startMinute), end: clock(row.endMinute) })}>تعديل</Button>;
    }
  } else if (["attendance", "teacher-attendance"].includes(page)) {
    const teacherPage = page === "teacher-attendance";
    rows = data[page] || [];
    columns = [[teacherPage ? "teacherId" : "childId", teacherPage ? "المعلمة" : "الطفل",
      (r) => teacherPage ? name(data.teachers?.find((t) => t.personId === r.teacherId)?.person) || r.teacherId : children.find((c) => c.personId === r.childId)?.name || r.childId],
    ["attendanceDate", "التاريخ"], ["status", "الحالة"], ["excuse", "العذر"]];
    if (teacherPage ? admin : office || role === "teacher") add = () => open("تسجيل / تعديل الحضور", [
      teacherPage ? select("teacherId", "المعلمة", data.teachers, "personId", (t) => name(t.person)) : childSelect,
      f("attendanceDate", "التاريخ", "date"), f("status", "الحالة", "select", { options: presentOptions }),
      f("isExcused", "الغياب بعذر", "checkbox"), f("excuse", "تفاصيل العذر", "textarea", { optional: true })
    ], (form) => api.post(`/${page}`, { ...form, isExcused: !!form.isExcused }));
    if (!teacherPage) actions = (row) => <Button secondary onClick={() => setAttachmentOwner({
      childId: row.childId, attendanceDate: row.attendanceDate,
      canUpload: office || row.recordedByUserId === currentUser.userId
    })}>مرفقات العذر</Button>;
  } else if (["messages", "admin-messages", "notes"].includes(page)) {
    const note = page === "notes", endpoint = note ? "notes" : "messages";
    rows = data[endpoint] || [];
    columns = [[note ? "noteText" : "text", "النص"], ["childId", "الطفل", (r) => children.find((c) => c.personId === r.childId)?.name || "عام"],
      ["senderUserId", "المرسل"], ["receiverUserId", "المستلم"]];
    const fields = [select("receiverUserId", "المستلم", data.contacts, "userId", "fullName"),
      { ...childSelect, optional: !note }, f(note ? "noteText" : "text", "النص", "textarea"),
      ...(note ? [f("noteCategory", "التصنيف")] : [])];
    add = () => open(note ? "إضافة ملاحظة عن طفل" : "إرسال رسالة", fields, (form) => api.post(`/${endpoint}`, form));
    if (!note) actions = (row) => <>
      <Button secondary onClick={() => open("الرد ضمن المحادثة نفسها", [f("text", "الرد", "textarea")],
        (form) => api.post("/messages", { ...form, childId: row.childId, replyToMessageId: row.messageId,
          receiverUserId: row.senderUserId === currentUser.userId ? row.receiverUserId : row.senderUserId }))}>رد</Button>
      <Button secondary onClick={() => setAttachmentOwner({ messageId: row.messageId, canUpload: row.senderUserId === currentUser.userId })}>المرفقات</Button>
    </>;
  } else if (page === "registration-requests") {
    rows = data[page] || [];
    columns = [["requestId", "الطلب"], ["data", "الطفل", (r) => name(r.data.child)], ["requestedLevel", "المستوى"], ["status", "الحالة"]];
    actions = (row) => <>
      <Button secondary onClick={() => open("تفاصيل طلب التسجيل", [
        f("answers", "الإجابات المقدمة كاملة", "textarea", { disabled: true, optional: true })
      ], async () => {}, { answers: JSON.stringify(row.data, null, 2) })}>عرض التفاصيل</Button>
      {row.status === "Pending" && <>
        <Button onClick={() => open("اعتماد الطلب", [f("identityVerified", "تحققت الإدارة من هوية ولي الأمر قبل الربط", "checkbox"),
          { ...select("classId", "الصف — يمكن التوزيع لاحقًا", data.classes, "classId", "className"), optional: true },
          f("enrollmentDate", "تاريخ التسجيل عند اختيار صف", "date", { optional: true })],
        async (form) => { const result = await api.put(`/registration-requests/${row.requestId}`, { ...form, status: "Approved" }); if (result.credentials) setCredentials(result.credentials); return result; })}>قبول</Button>
        <Button secondary onClick={() => open("رفض الطلب", [f("rejectionReason", "سبب الرفض", "textarea")],
          (form) => api.put(`/registration-requests/${row.requestId}`, { ...form, status: "Rejected" }))}>رفض</Button>
      </>}
    </>;
  } else if (page === "audit") {
    rows = data.audit || []; columns = [["occurredAt", "التاريخ"], ["actorUserId", "المستخدم"], ["activeRole", "الدور"], ["action", "العملية"], ["entityType", "الكيان"], ["entityId", "السجل"]];
  } else if (page === "reports") {
    rows = data.reports?.children || []; columns = [["name", "الطفل"], ["className", "الصف"], ["present", "أيام الحضور"], ["absent", "أيام الغياب"]];
  }
  return <div className="space-y-5">
    <div className="flex gap-3 flex-wrap justify-between">
      {add && <Button onClick={add}><Plus size={17} />إضافة</Button>}
      <Button secondary onClick={refresh}><RefreshCw size={16} />تحديث</Button>
      {page === "reports" && <Button secondary onClick={() => window.print()}><Printer size={16} />طباعة تقرير الخادم</Button>}
    </div>
    {loading ? <p role="status">جارٍ التحميل…</p> : error ? <p role="alert" className="text-red-700">{error}</p> :
      page === "dashboard" ? <div className="grid sm:grid-cols-3 gap-5">
        {Object.entries(data.dashboard || {}).map(([key, value]) => <div key={key} className="rounded-2xl p-6" style={card}>
          <h3>{({ children: "الأطفال", classes: "الصفوف", pendingRequests: "طلبات قيد المراجعة" })[key] || key}</h3><p className="text-3xl mt-3 font-bold" style={{ color: green }}>{value}</p>
        </div>)}
      </div> : <Grid rows={rows} columns={columns} actions={actions} />}
    {editor && <Editor {...editor} close={() => setEditor(null)} />}
    {health && <Health child={health} editable={office} close={() => setHealth(null)} />}
    {attachmentOwner && <Attachments owner={attachmentOwner} close={() => setAttachmentOwner(null)} />}
    {credentials && <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-5"><div className="rounded-2xl p-6 space-y-4 max-w-lg break-all" style={card}>
      <h2 className="font-bold">بيانات دخول مؤقتة — تظهر مرة واحدة</h2><p>{credentials.username}</p><p dir="ltr">{credentials.tempPassword}</p>
      <Button onClick={() => setCredentials(null)}>تم الاستلام</Button>
    </div></div>}
  </div>;
}

function Attachments({ owner, close }) {
  const params = new URLSearchParams(owner.messageId ? { messageId: owner.messageId } :
    { childId: owner.childId, attendanceDate: owner.attendanceDate });
  const { data, error, loading, refresh } = useResources([`attachments?${params}`]);
  const [file, setFile] = useState(null), [failure, setFailure] = useState(""), [busy, setBusy] = useState(false);
  return <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4" dir="rtl">
    <div className="rounded-2xl p-6 max-w-xl w-full space-y-4" style={card}>
      <h2 className="font-bold">المرفقات الخاصة</h2>
      {(error || failure) && <p role="alert" className="text-red-700">{error || failure}</p>}
      {loading ? <p>جارٍ التحميل…</p> : (data[`attachments?${params}`] || []).map((row) => <div key={row.attachmentId}>
        <Button secondary onClick={async () => {
          try {
            const response = await fetch(`${process.env.REACT_APP_API_URL || "http://localhost:26043/api"}/attachments/${row.attachmentId}`,
              { headers: { Authorization: `Bearer ${getAuthToken()}` } });
            if (!response.ok) throw new Error("تعذر فتح المرفق");
            const url = URL.createObjectURL(await response.blob()), link = document.createElement("a");
            link.href = url; link.download = row.originalName; link.click(); URL.revokeObjectURL(url);
          } catch (err) { setFailure(err.message); }
        }}>{row.originalName}</Button>
      </div>)}
      {owner.canUpload && <>
        <p className="text-xs">PNG / JPEG / WebP / PDF، بحد أقصى 5MB في الإعداد الافتراضي.</p>
        <input aria-label="ملف المرفق" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={(e) => setFile(e.target.files?.[0])} />
        <Button disabled={!file || busy} onClick={async () => {
          setBusy(true); setFailure("");
          try {
            const body = new FormData(); body.append("file", file);
            for (const [key, value] of params) body.append(key, value);
            await api.upload("/attachments", body); setFile(null); await refresh();
          } catch (err) { setFailure(err.message); } finally { setBusy(false); }
        }}>رفع المرفق</Button>
      </>}
      <Button secondary onClick={close}>إغلاق</Button>
    </div>
  </div>;
}

function AcademicPage() {
  const { data, loading, error, refresh } = useResources(["academic-years", "academic-terms"]);
  const [editor, setEditor] = useState(null), [calendar, setCalendar] = useState(null);
  const open = (title, fields, save) => setEditor({ title, fields, save: async (form) => { await save(form); await refresh(); } });
  const yearSelect = f("academicYearId", "السنة", "select", { numeric: true, options: optionsOf(data["academic-years"] || [], "academicYearId", "yearName") });
  return <div className="space-y-5">
    <div className="flex gap-3 flex-wrap">
      <Button onClick={() => open("سنة دراسية", [f("yearName", "اسم السنة"), f("startDate", "البداية", "date"), f("endDate", "النهاية", "date")], (form) => api.post("/academic-years", form))}>إضافة سنة</Button>
      <Button onClick={() => open("فصل دراسي", [yearSelect, f("semester", "الفصل"), f("startDate", "البداية", "date"), f("endDate", "النهاية", "date")], (form) => api.post("/academic-terms", form))}>إضافة فصل</Button>
      <Button onClick={() => open("يوم في التقويم", [yearSelect, f("calendarDate", "التاريخ", "date"), f("isSchoolDay", "يوم دوام", "checkbox"), f("reason", "العطلة / السبب", "text", { optional: true })],
        ({ academicYearId, ...entry }) => api.put(`/calendar/${academicYearId}`, { entries: [{ ...entry, isSchoolDay: !!entry.isSchoolDay }] }))}>إعداد يوم دوام / عطلة</Button>
    </div>
    {error && <p role="alert">{error}</p>}{loading && <p>جارٍ التحميل…</p>}
    <Grid rows={data["academic-years"] || []} columns={[["yearName", "السنة"], ["startDate", "البداية"], ["endDate", "النهاية"]]}
      actions={(r) => <Button secondary onClick={async () => { try { setCalendar(await api.get(`/calendar/${r.academicYearId}`)); } catch { setCalendar([]); } }}>عرض التقويم</Button>} />
    <Grid rows={data["academic-terms"] || []} columns={[["academicYearId", "السنة"], ["semester", "الفصل"], ["startDate", "البداية"], ["endDate", "النهاية"]]} />
    {calendar && <Grid rows={calendar} columns={[["calendarDate", "التاريخ"], ["isSchoolDay", "دوام", (r) => r.isSchoolDay ? "نعم" : "عطلة"], ["reason", "السبب"]]} />}
    {editor && <Editor {...editor} close={() => setEditor(null)} />}
  </div>;
}

export default function Workspace() {
  const { user, logout, switchRole, updateUser } = useUser();
  const [page, setPage] = useState(user.roleType === "parent" ? "children" : "dashboard");
  const [password, setPassword] = useState(false), [profileEdit, setProfileEdit] = useState(false);
  const { showError } = useToast();
  const navigate = (target) => { if (canOpen(user.roleType, target)) setPage(target); };
  const effectivePage = canOpen(user.roleType, page) ? page : "children";
  return <DashboardLayout activePage={effectivePage} onNavigate={navigate} onLogout={logout} pageTitle={labels[effectivePage]}>
    {user.roles?.length > 1 && <label className="block mb-5 text-sm">الدور الفعّال
      <select className="rounded-xl p-2 mr-3 border" value={user.activeRole} onChange={(e) => switchRole(e.target.value).catch((err) => showError(err.message))}>
        {user.roles.map((role) => <option key={role}>{role}</option>)}
      </select>
    </label>}
    {effectivePage === "academic" ? <AcademicPage /> : ["profile", "settings"].includes(effectivePage) ?
      <div className="rounded-3xl p-6 max-w-2xl space-y-5" style={card}>
        <h2 className="text-lg font-bold">{user.fullName}</h2><p>{user.email}</p><p>{user.phone}</p>
        <Button onClick={() => setPassword(true)}>تغيير كلمة المرور</Button>
        {effectivePage === "profile" && <Button secondary onClick={() => setProfileEdit(true)}>تعديل الهاتف</Button>}
        <p className="text-sm text-gray-500">الإشعارات محفوظة في حسابك. لا يوجد إرسال SMS أو بريد إلكتروني مفعّل.</p>
      </div> : <DomainPage key={`${user.userId}:${user.activeRole}:${effectivePage}`} page={effectivePage} role={user.roleType} />}
    {password && <ChangePasswordModal onClose={() => setPassword(false)} />}
    {profileEdit && <Editor title="الهاتف" fields={[f("phone", "الهاتف")]} initial={{ phone: user.phone || "" }} save={updateUser} close={() => setProfileEdit(false)} />}
  </DashboardLayout>;
}
