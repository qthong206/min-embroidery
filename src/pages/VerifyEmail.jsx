import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthCard from "../components/AuthCard";
import AuthFormField from "../components/AuthFormField";
import { authApi } from "../services/authApi";
import { registrationMessage } from "../services/registration";
import { emailError } from "../services/authValidation";
import { useAuthFormRequest } from "../hooks/useAuthFormRequest";

export default function VerifyEmail() {
  const location = useLocation();
  const navigate = useNavigate();
  const registeredEmail = typeof location.state?.email === "string" ? location.state.email.trim() : "";
  const emailLocked = Boolean(location.state?.registered && registeredEmail);
  const [email, setEmail] = useState(registeredEmail);
  const [otp, setOtp] = useState("");
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState(
    location.state?.deliveryFailed
      ? "Tài khoản đã được tạo nhưng email chưa gửi được. Hãy chọn Gửi lại mã xác minh."
      : location.state?.registered ? "Đăng ký thành công. Vui lòng kiểm tra email để lấy mã xác minh." : ""
  );
  const { pending, error, wait, run } = useAuthFormRequest();
  const errors = { ...error?.fieldErrors, ...fields };
  if (error?.code === "OTP_INVALID_OR_EXPIRED") errors.otp = registrationMessage(error);

  function send(resend = false) {
    const validation = {};
    if (emailError(email)) validation.email = emailError(email);
    if (!resend && !/^\d{6}$/.test(otp)) validation.otp = "Nhập mã gồm đúng 6 chữ số.";
    setFields(validation);
    setMessage("");
    if (Object.keys(validation).length) return;
    if (resend) {
      run(() => authApi.resendVerification({ email }), (data) => {
        setMessage(data.message);
        setOtp("");
      });
    } else {
      run(
        () => authApi.verifyEmail({ email, otp }),
        () => navigate("/login", { replace: true, state: { email: email.trim(), emailVerified: true } })
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-16">
      <AuthCard
        title="Xác minh email"
        subtitle={emailLocked
          ? "Nhập mã xác minh 6 số đã gửi tới hòm thư của bạn (mã có hiệu lực trong 5 phút)."
          : "Nhập email và mã xác minh 6 số đã gửi tới hòm thư của bạn (mã có hiệu lực trong 5 phút)."}
      >
        {message && (
          <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {message}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-[#A05A4A] bg-[#D48A7A]/15 border border-[#D48A7A]/30 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {registrationMessage(error)}
          </p>
        )}

        <form onSubmit={(event) => { event.preventDefault(); send(); }} noValidate className="space-y-4">
          <fieldset disabled={pending} className="space-y-4">
            {!emailLocked && (
              <AuthFormField
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />
            )}
            <AuthFormField
              name="otp"
              label="Mã xác minh (OTP)"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6 chữ số"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              error={errors.otp}
            />
          </fieldset>

          <button
            type="submit"
            disabled={pending || wait > 0}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-sm font-bold uppercase tracking-wider shadow-[0_8px_18px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {pending ? "Đang xử lý..." : wait > 0 ? `Thử lại sau ${wait}s` : "Xác minh tài khoản"}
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
            state={{ email: email.trim() }}
          >
            Đã xác minh xong? <span className="underline underline-offset-4">Đăng nhập</span>
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
