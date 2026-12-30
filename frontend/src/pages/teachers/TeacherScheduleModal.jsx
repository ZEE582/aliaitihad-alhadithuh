import { useState, useEffect } from "react";
import { Printer, CalendarClock } from "lucide-react";

import { api } from "../../services/api";
import { strings as S } from "../../constants/strings";
import { latinText, formatMinutes } from "../../utils/dates";
import {
  buildScheduleRows,
  computeScheduleAxis,
  getSessionBox,
} from "../../utils/schedule";

const DAY_LABELS = {
  sunday: S.teachers.scheduleDaySunday,
  monday: S.teachers.scheduleDayMonday,
  tuesday: S.teachers.scheduleDayTuesday,
  wednesday: S.teachers.scheduleDayWednesday,
  thursday: S.teachers.scheduleDayThursday,
  friday: S.teachers.scheduleDayFriday,
  saturday: S.teachers.scheduleDaySaturday,
};

const SUBJECT_COLORS = [
  { bg: "#EAF2EF", border: "#4C8577", text: "#2F3A36" },
  { bg: "#F0F4F8", border: "#6E8FB0", text: "#2F3A36" },
  { bg: "#FFF6E8", border: "#E8B24D", text: "#6B4E12" },
  { bg: "#FBEEEA", border: "#C25B4A", text: "#7A2E22" },
  { bg: "#F0EDF7", border: "#7E6BB0", text: "#3A2E63" },
  { bg: "#EAF7F2", border: "#3E9E86", text: "#1E5A4A" },
  { bg: "#FDF2F6", border: "#C25B8A", text: "#7A2E52" },
  { bg: "#F1F5EC", border: "#7FA84B", text: "#3F5A1E" },
];

const colorForSubject = (subjectId) => {
  const id = Number(subjectId);
  if (!Number.isFinite(id)) return SUBJECT_COLORS[0];
  return SUBJECT_COLORS[Math.abs(id) % SUBJECT_COLORS.length];
};

export default function TeacherScheduleModal({ teacher, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const result = await api.get(`/teachers/${teacher.PersonID}/schedule`);
        if (active) setData(result);
      } catch (err) {
        console.error("Teacher Schedule Fetch Error:", err);
        if (active) setData(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [teacher.PersonID]);

  const workHours = data?.workHours || { start: "08:00", end: "12:00" };
  const scheduleRows = buildScheduleRows(data?.days);
  const axis = computeScheduleAxis(workHours, scheduleRows);
  const hourTicks = axis.ticks;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 flex items-center justify-center p-4 z-50"
      style={{ backgroundColor: "#00000040" }}
    >
      <div
        className="w-full max-w-4xl rounded-3xl overflow-hidden max-h-[90vh] flex flex-col"
        style={{ backgroundColor: "#FFFFFF", boxShadow: "0 20px 60px rgba(47,58,54,0.15)" }}
      >
        <div
          className="p-6"
          style={{ backgroundColor: "#FCFAF4", borderBottom: "1px solid #EDE7D9" }}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center"
                style={{ backgroundColor: "#EAF2EF" }}
              >
                <CalendarClock size={20} style={{ color: "#4C8577" }} />
              </div>
              <div>
                <h3 className="text-lg font-bold" style={{ color: "#2F3A36" }}>
                  {S.teachers.scheduleModalTitle(teacher.name)}
                </h3>
                <p className="text-xs mt-1" style={{ color: "#7A8580" }}>
                  {S.teachers.scheduleWorkHours(workHours)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm"
                style={{ color: "#4C8577", backgroundColor: "#FFFFFF", border: "1px solid #4C8577" }}
              >
                <Printer size={15} />
                {S.reports.printButton}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl text-sm"
                style={{ color: "#7A8580", backgroundColor: "#FFFFFF", border: "1px solid #E2DCCC" }}
              >
                {S.sections.closeButton}
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 overflow-auto">
          {loading ? (
            <p className="text-center text-sm py-10" style={{ color: "#A8B0AB" }}>
              {S.teachers.scheduleLoading}
            </p>
          ) : !data ? (
            <p className="text-center text-sm py-10" style={{ color: "#A8B0AB" }}>
              {S.teachers.scheduleEmpty}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <div style={{ minWidth: 720 }}>
                  {/* Hour header */}
                  <div className="flex" style={{ marginRight: 96 }}>
                    {hourTicks.map((tick) => (
                      <div
                        key={tick}
                        className="text-xs text-center"
                        style={{ flex: 1, color: "#7A8580" }}
                      >
                        {formatMinutes(tick)}
                      </div>
                    ))}
                  </div>

                  {scheduleRows.map((row) => {
                    const dayKey = row.day;
                    const sessions = row.sessions;
                    return (
                      <div key={dayKey} className="flex items-stretch mt-2">
                        <div
                          className="w-24 shrink-0 rounded-xl flex items-center justify-center text-sm font-semibold"
                          style={{ backgroundColor: "#FCFAF4", color: "#2F3A36", border: "1px solid #EDE7D9" }}
                        >
                          {DAY_LABELS[dayKey]}
                        </div>

                        <div
                          className="relative flex-1 rounded-xl"
                          style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9", height: 56 }}
                        >
                          {hourTicks.map((tick) => (
                            <div
                              key={tick}
                              className="absolute top-0 bottom-0"
                              style={{
                                right: `${((tick - axis.startMinutes) / axis.totalMinutes) * 100}%`,
                                width: 1,
                                backgroundColor: "#EDE7D9",
                              }}
                            />
                          ))}

                          {sessions.length === 0 && (
                            <span
                              className="absolute inset-0 flex items-center justify-center text-[11px]"
                              style={{ color: "#C3C9C5" }}
                            >
                              {S.teachers.scheduleNoSessions}
                            </span>
                          )}

                          {sessions.map((session) => {
                            const color = colorForSubject(session.subjectId);
                            const box = getSessionBox(session, axis);
                            if (!box) {
                              return (
                                <div
                                  key={session.SessionID}
                                  className="absolute top-1 bottom-1 right-1 rounded-lg px-2 py-1 overflow-hidden"
                                  style={{
                                    width: "22%",
                                    backgroundColor: color.bg,
                                    border: `1px dashed ${color.border}`,
                                    color: color.text,
                                  }}
                                  title={`${latinText(session.subjectName || S.teachers.scheduleSubjectFallback)} · ${latinText(session.period)}`}
                                >
                                  <p className="text-[11px] font-bold truncate">
                                    {latinText(session.subjectName || S.teachers.scheduleSubjectFallback)}
                                  </p>
                                  <p className="text-[10px] truncate" style={{ opacity: 0.8 }}>
                                    {latinText(session.period)}
                                  </p>
                                </div>
                              );
                            }
                            return (
                              <div
                                key={session.SessionID}
                                className="absolute top-1 bottom-1 rounded-lg px-2 py-1 overflow-hidden"
                                style={{
                                  right: `${box.right}%`,
                                  width: `${box.width}%`,
                                  backgroundColor: color.bg,
                                  border: `1px solid ${color.border}`,
                                  color: color.text,
                                }}
                                title={`${latinText(session.subjectName || S.teachers.scheduleSubjectFallback)} · ${latinText(session.period)}`}
                              >
                                <p className="text-[11px] font-bold truncate">
                                  {latinText(session.subjectName || S.teachers.scheduleSubjectFallback)}
                                </p>
                                <p className="text-[10px] truncate" style={{ opacity: 0.8 }}>
                                  {latinText(session.sectionName || S.teachers.scheduleSectionFallback)}
                                  {" · "}
                                  {session.durationMinutes}
                                  {S.teachers.scheduleMinutes}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {data.ignored && data.ignored.length > 0 && (
                <p className="text-xs mt-4" style={{ color: "#B27A00" }}>
                  {S.teachers.scheduleIgnoredNote(data.ignored.length)}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
