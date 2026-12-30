const names = (value) => {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) throw new Error("يرجى إدخال الاسم الأول واسم العائلة");
  return { firstName: parts[0], lastName: parts[parts.length - 1],
    secondName: parts.slice(1, -1).join(" "), thirdName: "" };
};
export function registrationPayload(form) {
  const health = {
    declaration: form.healthDeclaration,
    generalNotes: [`حالة المطاعيم: ${form.vaccinated || "غير معروف"}`, form.otherCondition].filter(Boolean).join("\n"),
    careNotes: form.careNotes || "",
    surgeryDetails: form.surgeryDetails || "", medicineDetails: form.medicineDetails || "",
    specialNeeds: (form.specialNeeds || []).join("، "),
    allergies: (form.allergyNames || "").split("\n").map((n) => n.trim()).filter(Boolean).map((allergyName) => ({ allergyName })),
    diseases: (form.healthConditions || []).filter((n) => n !== "حساسية").map((diseaseName) => ({ diseaseName, relevantToCare: false })),
    vaccinations: (form.vaccineNames || "").split("\n").map((n) => n.trim()).filter(Boolean).map((vaccineName) => ({ vaccineName })),
  };
  if (form.healthConditions?.includes("حساسية") && !health.allergies.length) {
    throw new Error("يرجى ذكر الحساسية التي تم تحديدها");
  }
  const child = {
    ...names(form.childName), nationalId: form.childNationalId, birthDate: form.birthDate,
    gender: form.gender === "أنثى" ? "Female" : form.gender === "ذكر" ? "Male" : form.gender,
    birthplace: form.birthPlace, address: form.address, siblingsCount: Number(form.siblingsCount || 0),
    childOrder: form.childOrder ? Number(form.childOrder) : null, parentsStatus: form.parentsStatus,
    relationType: "Father", health
  };
  return {
    requestedLevel: form.requestedLevel, child,
    guardian: { ...names(form.fatherName), nationalId: form.fatherNationalId, email: form.fatherEmail,
      phone: form.fatherPhone, emergencyPhone: form.emergencyContact,
      job: form.fatherJob, workplace: form.fatherWorkplace },
    additionalChildren: (form.twins || []).map((t, index) => {
      const details = form.additionalDetails?.[index] || {};
      return { ...child, ...names(typeof t === "string" ? t : t.name), nationalId: details.nationalId,
        birthDate: details.birthDate, gender: details.gender,
        health: { declaration: details.healthDeclaration, generalNotes: details.healthNotes || "" } };
    })
  };
}
