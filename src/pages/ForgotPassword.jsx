import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AuthCard from "../components/AuthCard";
import AuthFormField from "../components/AuthFormField";
import { authApi } from "../services/authApi";
import { emailError } from "../services/authValidation";
import { recoveryMessage } from "../services/passwordRecovery";
import { useAuthFormRequest } from "../hooks/useAuthFormRequest";

export default function ForgotPassword() {
  const location = useLocation();
  const [email, setEmail] = useState(() => typeof location.state?.email === "string" ? location.state.email : "");
  const [fieldError, setFieldError] = useState(null);
  const [sent, setSent] = useState(null);
  const { pending, error, wait, run } = useAuthFormRequest();

  function submit(event) {
    event.preventDefault();
    const invalid = emailError(email);
    setFieldError(invalid);
    if (invalid) return;
    setSent(null);
    run(
      () => authApi.forgotPassword({ email }),
      (data) => setSent({ message: data.message, email: email.trim() })
    );
  }

  return (
    <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-16">
      <AuthCard
        title="Quên mật khẩu"
        subtitle="Nhập địa chỉ email của bạn để nhận mã khôi phục và đặt lại mật khẩu."
      >
        {sent && (
          <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {sent.message}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-[#A05A4A] bg-[#D48A7A]/15 border border-[#D48A7A]/30 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {recoveryMessage(error)}
          </p>
        )}

        <form onSubmit={submit} noValidate className="space-y-4">
          <AuthFormField
            name="email"
            label="Email đăng ký"
            type="email"
            autoComplete="email"
            value={email}
            disabled={pending}
            onChange={(e) => {
              setEmail(e.target.value);
              setSent(null);
            }}
            error={fieldError || error?.fieldErrors?.email}
          />

          <button
            type="submit"
            disabled={pending || wait > 0}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-sm font-bold uppercase tracking-wider shadow-[0_8px_18px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {pending ? "Đang xử lý..." : wait > 0 ? `Thử lại sau ${wait}s` : "Gửi mã khôi phục"}
          </button>
        </form>

        {sent && (
          <Link
            className="text-xs font-bold text-[#849CA9] hover:text-[#332E29] block text-center mt-5 uppercase tracking-wider"
            to="/reset-password"
            state={{ email: sent.email }}
          >
            Tiếp tục đặt lại mật khẩu →
          </Link>
        )}

        <div className="mt-6 pt-5 border-t border-[#DED9D0]/60 space-y-2 text-center">
          <Link
            className="text-xs text-[#7A7369] hover:text-[#849CA9] transition-colors block"
            to="/reset-password"
            state={{ email: email.trim() }}
          >
            Đã nhận được mã OTP? <span className="underline underline-offset-4">Đặt lại mật khẩu</span>
          </Link>
          <Link
            className="text-xs text-[#A39B8F] hover:text-[#332E29] transition-colors block"
            to="/login"
            state={{ email: email.trim() }}
          >
            ← Quay lại đăng nhập
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
