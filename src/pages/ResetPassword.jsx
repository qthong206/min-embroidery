import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthCard from "../components/AuthCard";
import AuthFormField from "../components/AuthFormField";
import { useAuth } from "../contexts/AuthContext";
import { authApi } from "../services/authApi";
import { emailError } from "../services/authValidation";
import { resetErrors, recoveryMessage } from "../services/passwordRecovery";
import { useAuthFormRequest } from "../hooks/useAuthFormRequest";

export default function ResetPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const { clearLocalSession } = useAuth();
  const [form, setForm] = useState(() => ({
    email: typeof location.state?.email === "string" ? location.state.email : "",
    otp: "",
    newPassword: "",
    confirmPassword: "",
  }));
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState("");
  const { pending, error, wait, run } = useAuthFormRequest();
  const errors = { ...error?.fieldErrors, ...fields };
  if (error?.code === "OTP_INVALID_OR_EXPIRED") errors.otp = recoveryMessage(error);

  function send(resend = false) {
    const validation = resend
      ? (emailError(form.email) ? { email: emailError(form.email) } : {})
      : resetErrors(form);
    setFields(validation);
    setMessage("");
    if (Object.keys(validation).length) return;
    if (resend) {
      run(
        () => authApi.forgotPassword({ email: form.email }),
        (data) => {
          setMessage(data.message);
          setForm((current) => ({ ...current, otp: "" }));
        }
      );
    } else {
      run(
        async () => {
          const result = await authApi.resetPassword(form);
          // Reset revokes existing JWTs. Cleanup also runs if the page unmounted while awaiting the API.
          clearLocalSession();
          return result;
        },
        () => navigate("/login", { replace: true, state: { email: form.email.trim(), passwordReset: true } })
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-16">
      <AuthCard
        title="Đặt lại mật khẩu"
        subtitle="Nhập mã OTP trong email (hiệu lực 5 phút) cùng mật khẩu mới của bạn."
      >
        {message && (
          <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {message}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-[#A05A4A] bg-[#D48A7A]/15 border border-[#D48A7A]/30 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {recoveryMessage(error)}
          </p>
        )}

        <form onSubmit={(event) => { event.preventDefault(); send(); }} noValidate className="space-y-4">
          <fieldset disabled={pending} className="space-y-4">
            <AuthFormField
              name="email"
              label="Email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              error={errors.email}
            />
            <AuthFormField
              name="otp"
              label="Mã xác minh (OTP)"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6 chữ số"
              value={form.otp}
              onChange={(e) => setForm({ ...form, otp: e.target.value })}
              error={errors.otp}
            />
            <AuthFormField
              name="newPassword"
              label="Mật khẩu mới"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              error={errors.newPassword}
            />
            <AuthFormField
              name="confirmPassword"
              label="Xác nhận mật khẩu mới"
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              error={errors.confirmPassword}
            />
          </fieldset>

          <p className="text-[11px] text-[#7A7369] leading-relaxed pl-1">
            Ít nhất 8 ký tự, có chữ và số; tối đa 72 byte UTF-8. Khoảng trắng trong mật khẩu được giữ nguyên.
          </p>

          <button
            type="submit"
            disabled={pending || wait > 0}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-sm font-bold uppercase tracking-wider shadow-[0_8px_18px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {pending ? "Đang xử lý..." : wait > 0 ? `Thử lại sau ${wait}s` : "Đặt lại mật khẩu"}
          </button>

          <button
            type="button"
            onClick={() => send(true)}
            disabled={pending || wait > 0}
            className="w-full py-3 px-4 rounded-2xl bg-[#FDFCFB] hover:bg-[#F3EFEB] text-[#7A7369] hover:text-[#332E29] text-xs font-bold uppercase tracking-wider border border-white/80 shadow-[2px_2px_8px_rgba(135,125,110,0.1)] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {wait > 0 ? `Gửi lại sau ${wait}s` : "Gửi lại mã xác minh"}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#DED9D0]/60 text-center">
          <Link
            className="text-xs font-semibold text-[#849CA9] hover:text-[#332E29] transition-colors"
            to="/login"
            state={{ email: form.email.trim() }}
          >
            ← Quay lại đăng nhập
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
