import { useEffect, useState } from "react";
import { Lock, Eye, EyeOff, ShieldAlert, LogOut, CheckCircle, Circle, X } from "lucide-react";
import { useUser } from "../context/UserContext";
import { useToast } from "../context/ToastContext";
import { strings as S } from "../constants/strings";

export default function ChangePasswordModal({ onClose }) {
  const { user, changePassword, logout } = useUser();
  const { showSuccess } = useToast();

  const forced = !!user?.mustChangePassword;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const rules = [
    { key: "length", ok: newPassword.length >= 8, label: S.changePassword.ruleLength },
    { key: "letter", ok: /[A-Za-z]/.test(newPassword), label: S.changePassword.ruleLetter },
    { key: "digit", ok: /\d/.test(newPassword), label: S.changePassword.ruleDigit },
    {
      key: "different",
      ok: newPassword.length > 0 && newPassword !== currentPassword,
      label: S.changePassword.ruleDifferent,
    },
  ];

  const allRulesOk = rules.every((rule) => rule.ok);

  const close = () => {
    if (loading) return;
    if (typeof onClose === "function") onClose();
  };

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, onClose]);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => close(), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError(S.changePassword.errorFillAll);
      return;
    }

    if (!allRulesOk) {
      setError(S.changePassword.errorRules);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(S.changePassword.errorMatch);
      return;
    }

    if (currentPassword === newPassword) {
      setError(S.changePassword.errorDifferent);
      return;
    }

    setLoading(true);

    try {
      await changePassword(currentPassword, newPassword);
      setSuccess(true);
      setLoading(false);
      showSuccess(S.changePassword.toastSuccess);
    } catch (err) {
      setLoading(false);
      setError(
        err.code === "password_requirements"
          ? S.changePassword.errorRules
          : err.message || S.changePassword.errorFailed
      );
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={close}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-xl overflow-hidden animate-fadeIn"
        style={{ border: "1px solid #EDE7D9" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="relative p-6 text-center"
          style={{
            backgroundColor: "#FCFAF4",
            borderBottom: "1px solid #EDE7D9",
          }}
        >
          <button
            type="button"
            onClick={close}
            disabled={loading}
            aria-label={S.changePassword.closeButton}
            className="absolute top-4 left-4 text-slate-400 hover:text-slate-600 transition disabled:opacity-40"
          >
            <X size={18} />
          </button>

          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-3 shadow-sm"
            style={{ backgroundColor: "#EAF2EF" }}
          >
            <ShieldAlert size={28} style={{ color: "#4C8577" }} />
          </div>

          <h2 className="text-xl font-bold" style={{ color: "#2F3A36" }}>
            {forced ? S.changePassword.title : S.changePassword.optionalTitle}
          </h2>

          <p className="text-xs mt-1.5 leading-relaxed text-slate-500">
            {forced
              ? S.changePassword.subtitle(user?.fullName)
              : S.changePassword.optionalSubtitle(user?.fullName)}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              className="rounded-xl p-3 text-xs leading-relaxed"
              style={{
                backgroundColor: "#C25B4A10",
                color: "#C25B4A",
                border: "1px solid #C25B4A25",
              }}
            >
              {error}
            </div>
          )}

          {success && (
            <div
              className="rounded-xl p-3 text-xs leading-relaxed flex items-center gap-2"
              style={{
                backgroundColor: "#4C857715",
                color: "#4C8577",
                border: "1px solid #4C857730",
              }}
            >
              <CheckCircle size={16} />
              <span>
                {forced ? S.changePassword.successMessage : S.changePassword.successMessageOptional}
              </span>
            </div>
          )}

          {/* Current Password */}
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "#2F3A36" }}>
              {S.changePassword.currentLabel}
            </label>
            <div className="relative">
              <Lock size={16} className="absolute top-1/2 -translate-y-1/2 right-3 text-slate-400" />
              <input
                type={showCurrent ? "text" : "password"}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={S.changePassword.currentPlaceholder}
                className="w-full rounded-xl py-2.5 pr-9 pl-9 text-xs outline-none transition"
                style={{
                  border: "1px solid #E2DCCC",
                  backgroundColor: "#FCFAF4",
                  color: "#2F3A36",
                }}
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="absolute top-1/2 -translate-y-1/2 left-3 text-slate-400 hover:text-slate-600"
              >
                {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "#2F3A36" }}>
              {S.changePassword.newLabel}
            </label>
            <div className="relative">
              <Lock size={16} className="absolute top-1/2 -translate-y-1/2 right-3 text-slate-400" />
              <input
                type={showNew ? "text" : "password"}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={S.changePassword.newPlaceholder}
                className="w-full rounded-xl py-2.5 pr-9 pl-9 text-xs outline-none transition"
                style={{
                  border: "1px solid #E2DCCC",
                  backgroundColor: "#FCFAF4",
                  color: "#2F3A36",
                }}
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute top-1/2 -translate-y-1/2 left-3 text-slate-400 hover:text-slate-600"
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <div className="mt-2 space-y-1">
              <p className="text-xs font-semibold" style={{ color: "#4A5551" }}>
                {S.changePassword.rulesTitle}
              </p>
              {rules.map((rule) => (
                <div key={rule.key} className="flex items-center gap-1.5 text-xs">
                  {rule.ok ? (
                    <CheckCircle size={13} style={{ color: "#4C8577" }} />
                  ) : (
                    <Circle size={13} style={{ color: "#A8B0AB" }} />
                  )}
                  <span style={{ color: rule.ok ? "#4C8577" : "#7A847F" }}>{rule.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "#2F3A36" }}>
              {S.changePassword.confirmLabel}
            </label>
            <div className="relative">
              <Lock size={16} className="absolute top-1/2 -translate-y-1/2 right-3 text-slate-400" />
              <input
                type={showConfirm ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={S.changePassword.confirmPlaceholder}
                className="w-full rounded-xl py-2.5 pr-9 pl-9 text-xs outline-none transition"
                style={{
                  border: "1px solid #E2DCCC",
                  backgroundColor: "#FCFAF4",
                  color: "#2F3A36",
                }}
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute top-1/2 -translate-y-1/2 left-3 text-slate-400 hover:text-slate-600"
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 space-y-2">
            <button
              type="submit"
              disabled={loading || success}
              className="w-full rounded-xl py-2.5 text-xs font-bold text-white transition disabled:opacity-60 shadow-sm"
              style={{ backgroundColor: "#4C8577" }}
            >
              {loading
                ? S.changePassword.saving
                : forced
                  ? S.changePassword.submitButton
                  : S.changePassword.submitButtonOptional}
            </button>

            <button
              type="button"
              onClick={close}
              disabled={loading}
              className="w-full rounded-xl py-2.5 text-xs font-semibold transition disabled:opacity-60"
              style={{
                backgroundColor: "#FCFAF4",
                color: "#4A5551",
                border: "1px solid #E2DCCC",
              }}
            >
              {S.changePassword.cancelButton}
            </button>

            <button
              type="button"
              onClick={logout}
              disabled={loading}
              className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-500 hover:text-red-600 transition disabled:opacity-60"
            >
              <LogOut size={14} />
              <span>{S.changePassword.logoutButton}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
