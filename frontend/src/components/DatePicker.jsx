import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { strings as S } from "../constants/strings";
import { toLatinDigits } from "../utils/dates";

function pad(n) {
  return String(n).padStart(2, "0");
}

function toIso(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseIso(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

function isValidIsoShape(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export default function DatePicker({
  value,
  onChange,
  min,
  max,
  required = false,
  placeholder,
  disabled = false,
  id,
  className = "",
  style,
}) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => {
    const parsed = parseIso(value);
    return parsed ? parsed.getFullYear() : new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    const parsed = parseIso(value);
    return parsed ? parsed.getMonth() : new Date().getMonth();
  });
  const [textValue, setTextValue] = useState(value || "");
  const [error, setError] = useState("");
  const rootRef = useRef(null);
  const inputRef = useRef(null);

  const todayIso = useMemo(() => toIso(new Date()), []);
  const minDate = useMemo(() => parseIso(min || ""), [min]);
  const maxDate = useMemo(() => parseIso(max || ""), [max]);

  useEffect(() => {
    setTextValue(value || "");
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const parsed = parseIso(value);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    const start = minDate ? minDate.getFullYear() : current - 80;
    const end = maxDate ? maxDate.getFullYear() : current + 10;
    const list = [];
    for (let y = end; y >= start; y -= 1) list.push(y);
    return list;
  }, [minDate, maxDate]);

  const grid = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(viewYear, viewMonth, d));
    return cells;
  }, [viewYear, viewMonth]);

  const isDisabledDay = (date) => {
    if (!date) return true;
    if (minDate && date < new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate())) return true;
    if (maxDate && date > new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate())) return true;
    return false;
  };

  const commit = (iso) => {
    setTextValue(iso);
    setError("");
    if (typeof onChange === "function") onChange(iso);
  };

  const handleSelect = (date) => {
    if (isDisabledDay(date)) return;
    commit(toIso(date));
    setOpen(false);
    if (inputRef.current) inputRef.current.focus();
  };

  const handleTextChange = (raw) => {
    const normalized = toLatinDigits(raw);
    setTextValue(normalized);
    if (normalized === "") {
      setError("");
      if (typeof onChange === "function") onChange("");
      return;
    }
    if (!isValidIsoShape(normalized)) {
      setError(S.datePicker.invalidFormat);
      return;
    }
    const parsed = parseIso(normalized);
    if (!parsed) {
      setError(S.datePicker.invalidFormat);
      return;
    }
    if (isDisabledDay(parsed)) {
      setError(S.datePicker.outOfRange);
      return;
    }
    setError("");
    if (typeof onChange === "function") onChange(normalized);
  };

  const handleBlur = () => {
    if (textValue && !parseIso(textValue)) {
      setError(S.datePicker.invalidFormat);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      setOpen(false);
    }
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    if (!isDisabledDay(now)) {
      commit(todayIso);
      setOpen(false);
    }
  };

  const clearValue = () => {
    commit("");
    setError("");
    setOpen(false);
  };

  const displayText = toLatinDigits(textValue || "");

  return (
    <div ref={rootRef} className={`relative ${className}`} dir="rtl">
      <div className="relative">
        <CalendarDays
          size={16}
          className="absolute top-1/2 -translate-y-1/2 right-3 pointer-events-none"
          style={{ color: "#A8B0AB" }}
        />
        <input
          id={id}
          ref={inputRef}
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={displayText}
          onChange={(e) => handleTextChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder || S.datePicker.placeholder}
          disabled={disabled}
          required={required}
          className="w-full rounded-xl py-2.5 pr-10 pl-9 text-sm outline-none text-left"
          style={{
            border: `1px solid ${error ? "#C25B4A" : "#E2DCCC"}`,
            backgroundColor: disabled ? "#F3EFE3" : "#FFFFFF",
            color: "#2F3A36",
            ...style,
          }}
        />
        {!!value && !disabled && (
          <button
            type="button"
            onClick={clearValue}
            aria-label={S.datePicker.clear}
            className="absolute top-1/2 -translate-y-1/2 left-3 text-slate-400 hover:text-slate-600"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {!!error && (
        <p className="text-xs mt-1.5" style={{ color: "#C25B4A" }}>
          {error}
        </p>
      )}

      {open && !disabled && (
        <div
          className="absolute z-40 mt-1 rounded-2xl shadow-xl p-3"
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #EDE7D9",
            width: "20rem",
            maxWidth: "90vw",
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <button
              type="button"
              onClick={goNextMonth}
              aria-label={S.datePicker.nextMonth}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[#FCFAF4]"
              style={{ border: "1px solid #E2DCCC", color: "#4C8577" }}
            >
              <ChevronRight size={17} />
            </button>

            <div className="flex items-center gap-1.5 flex-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="flex-1 rounded-lg py-1.5 px-1.5 text-xs outline-none"
                style={{ border: "1px solid #E2DCCC", color: "#2F3A36", backgroundColor: "#FCFAF4" }}
              >
                {S.datePicker.months.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-lg py-1.5 px-1.5 text-xs outline-none"
                style={{ border: "1px solid #E2DCCC", color: "#2F3A36", backgroundColor: "#FCFAF4" }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={goPrevMonth}
              aria-label={S.datePicker.prevMonth}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[#FCFAF4]"
              style={{ border: "1px solid #E2DCCC", color: "#4C8577" }}
            >
              <ChevronLeft size={17} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {S.datePicker.weekdays.map((day) => (
              <div
                key={day}
                className="text-center text-[11px] font-semibold py-1"
                style={{ color: "#7A8580" }}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {grid.map((date, index) => {
              if (!date) return <div key={`empty-${index}`} />;
              const iso = toIso(date);
              const disabledDay = isDisabledDay(date);
              const selected = iso === value;
              const isToday = iso === todayIso;
              const isFriday = date.getDay() === 5;

              let background = "transparent";
              let color = "#2F3A36";
              if (selected) {
                background = "#4C8577";
                color = "#FFFFFF";
              } else if (isToday) {
                background = "#EAF2EF";
                color = "#4C8577";
              } else if (isFriday) {
                color = "#C25B4A";
              }
              if (disabledDay) {
                color = "#C9CFCB";
                background = "transparent";
              }

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabledDay}
                  onClick={() => handleSelect(date)}
                  className="h-9 rounded-lg text-xs font-medium transition hover:bg-[#F4F8F7] disabled:hover:bg-transparent"
                  style={{ background, color }}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 mt-2 pt-2" style={{ borderTop: "1px solid #F3EFE3" }}>
            <button
              type="button"
              onClick={goToday}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "#EAF2EF", color: "#4C8577" }}
            >
              {S.datePicker.today}
            </button>
            <button
              type="button"
              onClick={clearValue}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "#FCFAF4", color: "#4A5551", border: "1px solid #E2DCCC" }}
            >
              {S.datePicker.clear}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
