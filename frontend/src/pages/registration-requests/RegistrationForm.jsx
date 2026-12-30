import { useState } from "react";
import { ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { useRegistrationRequests } from "../../context/RegistrationRequestsContext";

import { strings as S } from "../../constants/strings";
import DatePicker from "../../components/DatePicker";
import { toLatinDigits } from "../../utils/dates";
import { REBUILD } from "../../rebuild/permissions";

const STEPS = [
  S.registrationForm.stepChildData,
  S.registrationForm.stepHealthAndFamily,
  S.registrationForm.stepBehaviorAndCommunication,
];

const HEALTH_CONDITIONS = [
  "سكري أطفال",
  "صرع",
  "حساسية",
  "أزمة",
  "القلب",
  "فطريات",
  "جدري",
  "تقمل",
];

const SPECIAL_NEEDS = ["حركية", "سمعية", "بصرية", "نطقية"];

const PARENTS_STATUS = [
  "متزوجين",
  "مطلقين",
  "منفصلين",
  "أحدهما متوفى",
];

function normalizeTwin(twin) {
  if (typeof twin === "string") return twin;
  return twin?.name || "";
}

function Section({ title, children }) {
  return (
    <div
      className="rounded-2xl p-5 mb-4"
      style={{
        backgroundColor: "#FFFFFF",
        border: "1px solid #EDE7D9",
      }}
    >
      <h3
        className="text-sm font-bold mb-4"
        style={{ color: "#2F3A36" }}
      >
        {title}
      </h3>

      <div className="space-y-4">{children}</div>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder = "",
  min,
  max,
}) {
  if (type === "date") {
    return (
      <div>
        <label
          className="block text-sm font-medium mb-1.5"
          style={{ color: "#2F3A36" }}
        >
          {label}
          {required && (
            <span style={{ color: "#C25B4A" }}> *</span>
          )}
        </label>

        <DatePicker
          value={value}
          onChange={onChange}
          min={min}
          max={max}
          required={required}
        />
      </div>
    );
  }

  const numeric = type === "number" || type === "tel";

  return (
    <div>
      <label
        className="block text-sm font-medium mb-1.5"
        style={{ color: "#2F3A36" }}
      >
        {label}
        {required && (
          <span style={{ color: "#C25B4A" }}> *</span>
        )}
      </label>

      <input
        type={type}
        value={value}
        onChange={(e) => onChange(numeric ? toLatinDigits(e.target.value) : e.target.value)}
        required={required}
        placeholder={placeholder}
        min={min}
        max={max}
        lang={numeric ? "en-GB" : undefined}
        dir={numeric ? "ltr" : undefined}
        className="w-full rounded-xl py-2.5 px-3 text-sm outline-none transition"
        style={{
          border: "1px solid #E2DCCC",
          backgroundColor: "#FCFAF4",
          color: "#2F3A36",
        }}
      />
    </div>
  );
}

function RadioGroup({
  label,
  options,
  value,
  onChange,
}) {
  return (
    <div>
      {label && (
        <label
          className="block text-sm font-medium mb-1.5"
          style={{ color: "#2F3A36" }}
        >
          {label}
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option;

          return (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition"
              style={{
                backgroundColor: selected
                  ? "#4C8577"
                  : "#FCFAF4",
                color: selected
                  ? "#FBF7EF"
                  : "#4A5551",
                border: `1px solid ${
                  selected ? "#4C8577" : "#E2DCCC"
                }`,
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function YesNo({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <span
        className="text-sm"
        style={{ color: "#2F3A36" }}
      >
        {label}
      </span>

      <div className="flex gap-2 shrink-0">
        {["نعم", "لا"].map((option) => {
          const selected = value === option;

          return (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className="px-3 py-1 rounded-lg text-xs font-medium transition"
              style={{
                backgroundColor: selected
                  ? "#4C8577"
                  : "#FCFAF4",
                color: selected
                  ? "#FBF7EF"
                  : "#4A5551",
                border: `1px solid ${
                  selected ? "#4C8577" : "#E2DCCC"
                }`,
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CheckboxGroup({
  label,
  options,
  values,
  onToggle,
}) {
  return (
    <div>
      <label
        className="block text-sm font-medium mb-1.5"
        style={{ color: "#2F3A36" }}
      >
        {label}
      </label>

      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = values.includes(option);

          return (
            <button
              key={option}
              type="button"
              onClick={() => onToggle(option)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition"
              style={{
                backgroundColor: checked
                  ? "#C25B4A20"
                  : "#FCFAF4",
                color: checked
                  ? "#C25B4A"
                  : "#4A5551",
                border: `1px solid ${
                  checked ? "#C25B4A" : "#E2DCCC"
                }`,
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const initialForm = {
  // بيانات الطفل
  childName: "",
  childNationalId: "",
  requestedLevel: "",
  healthDeclaration: "",
  allergyNames: "",
  vaccineNames: "",
  careNotes: "",
  additionalDetails: {},
  gender: "",
  birthDate: "",
  birthPlace: "",
  address: "",
  homePhone: "",
  siblingsCount: "",
  childOrder: "",

  // الأب
  fatherName: "",
  fatherNationalId: "",
  fatherEmail: "",
  fatherJob: "",
  fatherWorkplace: "",
  fatherPhone: "",

  // أخوة الطفل (الإخوة / التوائم)
  twins: [],

  // الأم
  motherName: "",
  motherJob: "",
  motherWorkplace: "",
  motherPhone: "",

  // الوضع العائلي
  parentsStatus: "",
  travelingParent: "",
  deceasedParent: "",
  parentsRelation: "",

  // الحالة الصحية
  healthConditions: [],
  otherCondition: "",
  hadSurgery: "",
  surgeryDetails: "",
  takesMedicine: "",
  medicineDetails: "",
  vaccinated: "",

  // الاحتياجات الخاصة
  specialNeeds: [],
  specialNeedsSupervisor: "",
  familyHasSpecialNeeds: "",
  familySpecialNeedsCount: "",
  familySpecialNeedsType: "",

  // السلوكيات
  bedwetting: "",
  eatsBreakfast: "",
  sleepsNormally: "",
  nervous: "",
  introvertShy: "",
  aggressive: "",
  stuttering: "",

  // الطوارئ
  emergencyContact: "",
};

export default function RegistrationForm({
  onBack,
  onSubmitted,
}) {
  const { submitRequest } = useRegistrationRequests();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [sending, setSending] = useState(false);

  const update = (field) => (value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const toggleCheckbox = (field) => (option) => {
    setForm((prev) => {
      const current = prev[field] || [];

      const updated = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];

      return {
        ...prev,
        [field]: updated,
      };
    });
  };

  const handleNext = () => {
    setStep((current) =>
      Math.min(current + 1, STEPS.length - 1)
    );
  };

  const handlePrev = () => {
    setStep((current) =>
      Math.max(current - 1, 0)
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setSubmitError("");

    const twinsForSubmit = (form.twins || []).map(normalizeTwin).map((name) => name.trim()).filter(Boolean);

    try {
      const newRequest = await submitRequest({
        ...form,
        twins: twinsForSubmit,
      });

      if (newRequest?.error) throw new Error(newRequest.error);
      setReceipt(newRequest);
      setSubmitted(true);

      if (onSubmitted) {
        onSubmitted(newRequest);
      }
    } catch (err) {
      setSubmitError(err.message || S.registrationForm.submitFailedMessage);
    } finally {
      setSending(false);
    }
  };

  if (submitted) {
    return (
      <div
        dir="rtl"
        className="min-h-screen w-full flex items-center justify-center px-4"
        style={{ backgroundColor: "#FBF7EF" }}
      >
        <div className="max-w-md w-full text-center">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
            style={{
              backgroundColor: "#4C857720",
            }}
          >
            <CheckCircle2
              size={32}
              style={{ color: "#4C8577" }}
            />
          </div>

          <h2
            className="text-lg font-bold mb-2"
            style={{ color: "#2F3A36" }}
          >
            {S.registrationForm.submittedSuccessTitle}
          </h2>

          <p
            className="text-sm leading-6 mb-6"
            style={{ color: "#7A8580" }}
          >
            {S.registrationForm.submittedSuccessMessage}
          </p>

          <div
            className="rounded-xl px-4 py-3 mb-6 text-xs leading-5"
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EDE7D9",
              color: "#7A8580",
            }}
          >
            {S.registrationForm.keepContactInfoMessage}
            {REBUILD && receipt && (
              <div className="mt-3 break-all text-right" dir="rtl">
                <p>احتفظ برقم الطلب ورمز المتابعة الخاص؛ تستطيع معرفة نتيجة القبول أو الرفض من شاشة الدخول.</p>
                <p>رقم الطلب: {receipt.requestId}</p>
                <p dir="ltr">{receipt.trackingToken}</p>
                <button type="button" onClick={() => {
                  const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
                  const link = document.createElement("a");
                  link.href = url; link.download = `registration-${receipt.requestId}.json`; link.click();
                  URL.revokeObjectURL(url);
                }} className="mt-2 underline">حفظ إيصال المتابعة الخاص</button>
              </div>
            )}
          </div>

          <button
            onClick={onBack}
            className="rounded-xl px-6 py-2.5 text-sm font-semibold text-white transition"
            style={{ backgroundColor: "#4C8577" }}
          >
            {S.registrationForm.backToLoginButton}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen w-full px-4 py-8"
      style={{ backgroundColor: "#FBF7EF" }}
    >
      <div className="max-w-2xl mx-auto">
        {/* العودة */}
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-medium mb-5 transition"
          style={{ color: "#4C8577" }}
        >
          <ArrowRight size={16} />
          {S.registrationForm.backToLoginButton}
        </button>

        {/* العنوان */}
        <div className="mb-6">
          <h1
            className="text-xl font-bold mb-1"
            style={{ color: "#2F3A36" }}
          >
            {S.registrationForm.formTitle}
          </h1>

          <p
            className="text-sm leading-6"
            style={{ color: "#7A8580" }}
          >
            {S.registrationForm.formIntro}
          </p>
        </div>

        {/* شريط الخطوات */}
        <div className="flex items-start gap-2 mb-7">
          {STEPS.map((label, index) => {
            const active = index <= step;

            return (
              <div
                key={label}
                className="flex-1"
              >
                <div
                  className="h-1.5 rounded-full mb-1.5"
                  style={{
                    backgroundColor: active
                      ? "#4C8577"
                      : "#EDE7D9",
                  }}
                />

                <p
                  className="text-[11px] font-medium text-center"
                  style={{
                    color: active
                      ? "#4C8577"
                      : "#A8B0AB",
                  }}
                >
                  {label}
                </p>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleSubmit}>
          {REBUILD && (
            <Section title="بيانات الهوية والمستوى والإقرار الصحي">
              <TextField label="رقم هوية الطفل" value={form.childNationalId} onChange={update("childNationalId")} required />
              <TextField label="المستوى المطلوب" value={form.requestedLevel} onChange={update("requestedLevel")} required />
              <label className="block text-sm">الإقرار الصحي
                <select className="w-full rounded-xl p-3 border mt-2" value={form.healthDeclaration} onChange={(e) => update("healthDeclaration")(e.target.value)} required>
                  <option value="">اختر</option><option value="Provided">تم تعبئة الحالات</option>
                  <option value="None">لا توجد حالات مرضية أو حساسية</option><option value="Unknown">غير معروف</option>
                </select>
              </label>
              <TextField label="الحساسيات — افصل كل حساسية بسطر" value={form.allergyNames} onChange={update("allergyNames")} />
              <TextField label="أسماء المطاعيم المتوفرة — لا تُدخل أسماء غير معروفة" value={form.vaccineNames} onChange={update("vaccineNames")} />
              <TextField label="تعليمات الرعاية اللازمة للمعلمة" value={form.careNotes} onChange={update("careNotes")} />
              {(form.twins || []).map((twin, index) => {
                const details = form.additionalDetails[index] || {};
                const setDetail = (key) => (value) => update("additionalDetails")({ ...form.additionalDetails, [index]: { ...details, [key]: value } });
                return <div key={index} className="space-y-3 border rounded-xl p-3">
                  <p>{normalizeTwin(twin)}</p>
                  <TextField label="رقم الهوية" value={details.nationalId || ""} onChange={setDetail("nationalId")} required />
                  <TextField label="تاريخ الميلاد" type="date" value={details.birthDate || ""} onChange={setDetail("birthDate")} required />
                  <select aria-label="الجنس" required value={details.gender || ""} onChange={(e) => setDetail("gender")(e.target.value)}><option value="">الجنس</option><option value="Female">أنثى</option><option value="Male">ذكر</option></select>
                  <select aria-label="الإقرار الصحي للطفل الإضافي" required value={details.healthDeclaration || ""} onChange={(e) => setDetail("healthDeclaration")(e.target.value)}><option value="">الإقرار الصحي</option><option value="Provided">معبأ</option><option value="None">لا توجد حالات</option><option value="Unknown">غير معروف</option></select>
                  <TextField label="التفاصيل الصحية الخاصة بهذا الطفل" value={details.healthNotes || ""} onChange={setDetail("healthNotes")} />
                </div>;
              })}
            </Section>
          )}
          {/* =========================================
              STEP 1
          ========================================= */}
          {step === 0 && (
            <>
              <Section title={S.registrationForm.sectionBasicChildData}>
                <TextField
                  label={S.registrationForm.childFullNameLabel}
                  value={form.childName}
                  onChange={update("childName")}
                  required
                  placeholder={S.registrationForm.childFullNamePlaceholder}
                />

                <RadioGroup
                  label={S.registrationForm.genderLabel}
                  options={["ذكر", "أنثى"]}
                  value={form.gender}
                  onChange={update("gender")}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label={S.registrationForm.birthDateLabel}
                    type="date"
                    value={form.birthDate}
                    onChange={update("birthDate")}
                    required
                  />

                  <TextField
                    label={S.registrationForm.birthPlaceLabel}
                    value={form.birthPlace}
                    onChange={update("birthPlace")}
                    placeholder={S.registrationForm.birthPlacePlaceholder}
                  />
                </div>
              </Section>

              <Section title={S.registrationForm.sectionAddressAndContact}>
                <TextField
                  label={S.registrationForm.currentAddressLabel}
                  value={form.address}
                  onChange={update("address")}
                  placeholder={S.registrationForm.currentAddressPlaceholder}
                />

                <TextField
                  label={S.registrationForm.homePhoneLabel}
                  value={form.homePhone}
                  onChange={update("homePhone")}
                  type="tel"
                  placeholder="059-XXXXXXX"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label={S.registrationForm.siblingsCountLabel}
                    type="number"
                    value={form.siblingsCount}
                    onChange={update("siblingsCount")}
                  />

                  <TextField
                    label={S.registrationForm.childOrderLabel}
                    type="number"
                    value={form.childOrder}
                    onChange={update("childOrder")}
                  />
                </div>
              </Section>

              <Section title={S.registrationForm.sectionTwins}>
                <p
                  className="text-xs leading-5 mb-3"
                  style={{ color: "#7A8580" }}
                >
                  {S.registrationForm.twinsHint}
                </p>

                {form.twins.map((rawTwin, index) => {
                  const twinName = normalizeTwin(rawTwin);

                  return (
                    <div
                      key={index}
                      className="mb-3"
                    >
                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <TextField
                            label={`${S.registrationForm.twinsLabel} ${index + 1}`}
                            value={twinName}
                            onChange={(value) => {
                              const updated = form.twins.map((item, i) =>
                                i === index ? value : normalizeTwin(item)
                              );
                              update("twins")(updated);
                            }}
                            placeholder={S.registrationForm.childFullNamePlaceholder}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = form.twins
                              .filter((_, i) => i !== index)
                              .map(normalizeTwin);
                            update("twins")(updated);
                          }}
                          className="px-3 py-2.5 rounded-xl text-xs font-semibold transition"
                          style={{
                            border: "1px solid #E2DCCC",
                            backgroundColor: "#FFFFFF",
                            color: "#C25B4A",
                          }}
                        >
                          {S.registrationForm.twinsRemoveButton}
                        </button>
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    update("twins")([
                      ...form.twins.map(normalizeTwin),
                      "",
                    ])
                  }
                  className="px-4 py-2 rounded-xl text-sm font-semibold transition"
                  style={{
                    border: "1px solid #4C8577",
                    backgroundColor: "#EAF2EF",
                    color: "#4C8577",
                  }}
                >
                  {S.registrationForm.twinsAddButton}
                </button>
              </Section>

              <Section title={S.registrationForm.sectionFatherData}>
                <TextField
                  label={S.registrationForm.fatherNameLabel}
                  value={form.fatherName}
                  onChange={update("fatherName")}
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label={S.registrationForm.fatherNationalIdLabel}
                    value={form.fatherNationalId}
                    onChange={update("fatherNationalId")}
                    placeholder={S.registrationForm.fatherNationalIdPlaceholder}
                  />

                  <TextField
                    label={S.registrationForm.fatherEmailLabel}
                    type="email"
                    value={form.fatherEmail}
                    onChange={update("fatherEmail")}
                    placeholder={S.registrationForm.fatherEmailPlaceholder}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label={S.registrationForm.fatherJobLabel}
                    value={form.fatherJob}
                    onChange={update("fatherJob")}
                  />

                  <TextField
                    label={S.registrationForm.workplaceLabel}
                    value={form.fatherWorkplace}
                    onChange={update("fatherWorkplace")}
                  />
                </div>

                <TextField
                  label={S.registrationForm.fatherPhoneLabel}
                  value={form.fatherPhone}
                  onChange={update("fatherPhone")}
                  type="tel"
                  required
                  placeholder="059-XXXXXXX"
                />
              </Section>

              <Section title={S.registrationForm.sectionMotherData}>
                <TextField
                  label={S.registrationForm.motherNameLabel}
                  value={form.motherName}
                  onChange={update("motherName")}
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label={S.registrationForm.motherJobLabel}
                    value={form.motherJob}
                    onChange={update("motherJob")}
                  />

                  <TextField
                    label={S.registrationForm.workplaceLabel}
                    value={form.motherWorkplace}
                    onChange={update("motherWorkplace")}
                  />
                </div>

                <TextField
                  label={S.registrationForm.motherPhoneLabel}
                  value={form.motherPhone}
                  onChange={update("motherPhone")}
                  type="tel"
                  required
                  placeholder="059-XXXXXXX"
                />
              </Section>

              <Section title={S.registrationForm.sectionParentsStatus}>
                <RadioGroup
                  label=""
                  options={PARENTS_STATUS}
                  value={form.parentsStatus}
                  onChange={update("parentsStatus")}
                />
              </Section>
            </>
          )}

          {/* =========================================
              STEP 2
          ========================================= */}
          {step === 1 && (
            <>
              <Section title={S.registrationForm.sectionFamilyStatus}>
                <RadioGroup
                  label={S.registrationForm.travelingParentQuestion}
                  options={["الأب", "الأم", "لا يوجد"]}
                  value={form.travelingParent}
                  onChange={update("travelingParent")}
                />

                <RadioGroup
                  label={S.registrationForm.deceasedParentQuestion}
                  options={["الأب", "الأم", "لا يوجد"]}
                  value={form.deceasedParent}
                  onChange={update("deceasedParent")}
                />

                <TextField
                  label={S.registrationForm.parentsRelationLabel}
                  value={form.parentsRelation}
                  onChange={update("parentsRelation")}
                  placeholder={S.registrationForm.parentsRelationPlaceholder}
                />
              </Section>

              <Section title={S.registrationForm.sectionHealthStatus}>
                <CheckboxGroup
                  label={S.registrationForm.healthConditionsQuestion}
                  options={HEALTH_CONDITIONS}
                  values={form.healthConditions}
                  onToggle={toggleCheckbox("healthConditions")}
                />

                <TextField
                  label={S.registrationForm.otherConditionLabel}
                  value={form.otherCondition}
                  onChange={update("otherCondition")}
                  placeholder={S.registrationForm.otherConditionPlaceholder}
                />

                <YesNo
                  label={S.registrationForm.surgeryQuestion}
                  value={form.hadSurgery}
                  onChange={update("hadSurgery")}
                />

                {form.hadSurgery === "نعم" && (
                  <TextField
                    label={S.registrationForm.surgeryDetailsLabel}
                    value={form.surgeryDetails}
                    onChange={update("surgeryDetails")}
                    placeholder={S.registrationForm.surgeryDetailsPlaceholder}
                  />
                )}

                <YesNo
                  label={S.registrationForm.medicineQuestion}
                  value={form.takesMedicine}
                  onChange={update("takesMedicine")}
                />

                {form.takesMedicine === "نعم" && (
                  <TextField
                    label={S.registrationForm.medicineDetailsLabel}
                    value={form.medicineDetails}
                    onChange={update("medicineDetails")}
                    placeholder={S.registrationForm.medicineDetailsPlaceholder}
                  />
                )}

                <YesNo
                  label={S.registrationForm.vaccinationQuestion}
                  value={form.vaccinated}
                  onChange={update("vaccinated")}
                />
              </Section>

              <Section title={S.registrationForm.sectionSpecialNeeds}>
                <CheckboxGroup
                  label={S.registrationForm.specialNeedsQuestion}
                  options={SPECIAL_NEEDS}
                  values={form.specialNeeds}
                  onToggle={toggleCheckbox("specialNeeds")}
                />

                {form.specialNeeds.length > 0 && (
                  <TextField
                    label={S.registrationForm.specialNeedsSupervisorLabel}
                    value={form.specialNeedsSupervisor}
                    onChange={update(
                      "specialNeedsSupervisor"
                    )}
                    placeholder={S.registrationForm.specialNeedsSupervisorPlaceholder}
                  />
                )}

                <YesNo
                  label={S.registrationForm.familySpecialNeedsQuestion}
                  value={form.familyHasSpecialNeeds}
                  onChange={update(
                    "familyHasSpecialNeeds"
                  )}
                />

                {form.familyHasSpecialNeeds === "نعم" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextField
                      label={S.registrationForm.countLabel}
                      type="number"
                      value={
                        form.familySpecialNeedsCount
                      }
                      onChange={update(
                        "familySpecialNeedsCount"
                      )}
                    />

                    <TextField
                      label={S.registrationForm.conditionTypeLabel}
                      value={
                        form.familySpecialNeedsType
                      }
                      onChange={update(
                        "familySpecialNeedsType"
                      )}
                    />
                  </div>
                )}
              </Section>
            </>
          )}

          {/* =========================================
              STEP 3
          ========================================= */}
          {step === 2 && (
            <>
              <Section title={S.registrationForm.sectionBehaviorAndHabits}>
                <YesNo
                  label={S.registrationForm.bedwettingQuestion}
                  value={form.bedwetting}
                  onChange={update("bedwetting")}
                />

                <YesNo
                  label={S.registrationForm.breakfastQuestion}
                  value={form.eatsBreakfast}
                  onChange={update("eatsBreakfast")}
                />

                <YesNo
                  label={S.registrationForm.sleepQuestion}
                  value={form.sleepsNormally}
                  onChange={update("sleepsNormally")}
                />

                <YesNo
                  label={S.registrationForm.nervousQuestion}
                  value={form.nervous}
                  onChange={update("nervous")}
                />

                <YesNo
                  label={S.registrationForm.introvertShyQuestion}
                  value={form.introvertShy}
                  onChange={update("introvertShy")}
                />

                <YesNo
                  label={S.registrationForm.aggressiveQuestion}
                  value={form.aggressive}
                  onChange={update("aggressive")}
                />

                <YesNo
                  label={S.registrationForm.stutteringQuestion}
                  value={form.stuttering}
                  onChange={update("stuttering")}
                />
              </Section>

              <Section title={S.registrationForm.sectionEmergencyContact}>
                <TextField
                  label={S.registrationForm.emergencyContactLabel}
                  value={form.emergencyContact}
                  onChange={update(
                    "emergencyContact"
                  )}
                  required
                  placeholder={S.registrationForm.emergencyContactPlaceholder}
                />
              </Section>

              <div
                className="rounded-xl px-4 py-3 mb-4 text-xs leading-5"
                style={{
                  backgroundColor: "#FCFAF4",
                  border: "1px solid #F3EFE3",
                  color: "#7A8580",
                }}
              >
                {S.registrationForm.privacyNotice}
              </div>
            </>
          )}

          {submitError && (
            <div
              className="rounded-xl p-3 mb-3 text-xs leading-relaxed"
              style={{
                backgroundColor: "#C25B4A10",
                color: "#C25B4A",
                border: "1px solid #C25B4A25",
              }}
            >
              {submitError}
            </div>
          )}

          {/* أزرار التنقل */}
          <div className="flex gap-3 mt-2">
            {step > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition"
                style={{
                  border: "1px solid #E2DCCC",
                  backgroundColor: "#FFFFFF",
                  color: "#4A5551",
                }}
              >
                {S.registrationForm.prevStepButton}
                <ArrowRight size={16} />
              </button>
            )}

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition"
                style={{
                  backgroundColor: "#4C8577",
                }}
              >
                {S.registrationForm.nextStepButton}
                <ArrowLeft size={16} />
              </button>
            ) : (
              <button
                type="submit"
                className="flex-1 rounded-xl py-2.5 text-sm font-semibold text-white transition"
                style={{
                  backgroundColor: "#4C8577",
                }}
              >
                {S.registrationForm.submitButton}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
