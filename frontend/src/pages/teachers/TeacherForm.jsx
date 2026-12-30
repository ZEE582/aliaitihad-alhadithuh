import { useState } from "react";
import { X, Award } from "lucide-react";
import { strings as S } from "../../constants/strings";

export default function TeacherForm({ initialData, onClose, onSave }) {
  const [qualification, setQualification] = useState(initialData?.qualification || "");
  const [specialization, setSpecialization] = useState(initialData?.specialization || "");
  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <form onSubmit={(event) => { event.preventDefault(); onSave({ qualification, specialization }); }}
        className="w-full max-w-lg rounded-3xl p-6 shadow-xl space-y-5"
        style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE7D9" }}>
        <div className="flex justify-between items-center">
          <div><h3 className="font-bold text-lg">{S.teachers.editTitle}</h3>
            <p className="text-xs text-[#7A8580]">{initialData?.name}</p></div>
          <button type="button" onClick={onClose}><X size={18} /></button>
        </div>
        <label className="block text-sm font-medium"><Award size={16} className="inline ml-2" />
          المؤهل العلمي *
          <input required value={qualification} onChange={(event) => setQualification(event.target.value)}
            className="block w-full rounded-xl p-3 mt-2" style={{ border: "1px solid #E2DCCC" }} />
        </label>
        <label className="block text-sm font-medium">التخصص
          <input value={specialization} onChange={(event) => setSpecialization(event.target.value)}
            className="block w-full rounded-xl p-3 mt-2" style={{ border: "1px solid #E2DCCC" }} />
        </label>
        <div className="flex gap-3">
          <button type="submit" className="rounded-xl px-5 py-2.5 text-white bg-[#4C8577]">حفظ</button>
          <button type="button" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}
