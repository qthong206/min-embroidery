import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthFormField from "../components/AuthFormField";
import { authApi } from "../services/authApi";
import { registrationMessage } from "../services/registration";
import { emailError } from "../services/authValidation";
import { useAuthFormRequest } from "../hooks/useAuthFormRequest";
export default function VerifyEmail() {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(() => typeof location.state?.email === "string" ? location.state.email : "");
  const [otp, setOtp] = useState("");
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState(location.state?.registered ? "Đăng ký thành công. Vui lòng kiểm tra email để lấy mã xác minh." : "");
  const { pending, error, wait, run } = useAuthFormRequest();
  const errors = { ...error?.fieldErrors, ...fields };
  if (error?.code === "OTP_INVALID_OR_EXPIRED") errors.otp = registrationMessage(error);
  function send(resend = false) {
    const validation = {};
    if (emailError(email)) validation.email = emailError(email);
    if (!resend && !/^\d{6}$/.test(otp)) validation.otp = "Nhập mã gồm đúng 6 chữ số.";
    setFields(validation); setMessage("");
    if (Object.keys(validation).length) return;
    if (resend) run(() => authApi.resendVerification({ email }), data => { setMessage(data.message); setOtp(""); });
    else run(() => authApi.verifyEmail({ email, otp }), () => navigate("/login", { replace: true, state: { email: email.trim(), emailVerified: true } }));
  }
  return <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-12">
    <div className="w-full max-w-md bg-[#F3EFEB] rounded-3xl p-8 shadow-lg">
      <h1 className="font-serif text-2xl text-center mb-6">Xác minh email</h1>
      <p className="text-sm mb-4">Nhập email và mã xác minh trong email. Mã có hiệu lực 5 phút.</p>
      {message && <p role="status" className="text-green-800 mb-4">{message}</p>}
      {error && <p role="alert" className="text-red-700 text-sm mb-4">{registrationMessage(error)}</p>}
      <form onSubmit={event => { event.preventDefault(); send(); }} noValidate className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <AuthFormField name="email" label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} error={errors.email} />
          <AuthFormField name="otp" label="Mã OTP" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e => setOtp(e.target.value)} error={errors.otp} />
        </fieldset>
        <button disabled={pending || wait > 0} className="w-full rounded-xl p-3 bg-[#849CA9] text-white disabled:opacity-50">{pending ? "Đang xử lý..." : wait > 0 ? `Thử lại sau ${wait}s` : "Xác minh"}</button>
        <button type="button" onClick={() => send(true)} disabled={pending || wait > 0} className="w-full rounded-xl p-3 border disabled:opacity-50">{wait > 0 ? `Gửi lại sau ${wait}s` : "Gửi lại mã"}</button>
      </form>
      <Link className="underline block text-center mt-5" to="/login" state={{ email: email.trim() }}>Đăng nhập</Link>
    </div>
  </div>;
}
