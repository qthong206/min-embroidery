import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
  const [form, setForm] = useState(() => ({ email: typeof location.state?.email === "string" ? location.state.email : "", otp: "", newPassword: "", confirmPassword: "" }));
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState("");
  const { pending, error, wait, run } = useAuthFormRequest();
  const errors = { ...error?.fieldErrors, ...fields };
  if (error?.code === "OTP_INVALID_OR_EXPIRED") errors.otp = recoveryMessage(error);
  function send(resend = false) {
    const validation = resend ? (emailError(form.email) ? { email: emailError(form.email) } : {}) : resetErrors(form);
    setFields(validation); setMessage("");
    if (Object.keys(validation).length) return;
    if (resend) run(() => authApi.forgotPassword({ email: form.email }), data => {
      setMessage(data.message); setForm(current => ({ ...current, otp: "" }));
    });
    else run(async () => {
      const result = await authApi.resetPassword(form);
      // Reset revokes existing JWTs. Cleanup also runs if the page unmounted while awaiting the API.
      clearLocalSession();
      return result;
    }, () => navigate("/login", { replace: true, state: { email: form.email.trim(), passwordReset: true } }));
  }
  return <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-12">
    <div className="w-full max-w-md bg-[#F3EFEB] rounded-3xl p-8 shadow-lg">
      <h1 className="font-serif text-2xl text-center mb-6">Đặt lại mật khẩu</h1>
      <p className="text-sm mb-4">Nhập mã đặt lại mật khẩu trong email (hiệu lực 5 phút) và mật khẩu mới.</p>
      {message && <p role="status" className="text-green-800 mb-4">{message}</p>}
      {error && <p role="alert" className="text-red-700 text-sm mb-4">{recoveryMessage(error)}</p>}
      <form onSubmit={event => { event.preventDefault(); send(); }} noValidate className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <AuthFormField name="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} error={errors.email} />
          <AuthFormField name="otp" label="Mã OTP" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={form.otp} onChange={e => setForm({ ...form, otp: e.target.value })} error={errors.otp} />
          <AuthFormField name="newPassword" label="Mật khẩu mới" type="password" autoComplete="new-password" value={form.newPassword} onChange={e => setForm({ ...form, newPassword: e.target.value })} error={errors.newPassword} />
          <AuthFormField name="confirmPassword" label="Xác nhận mật khẩu mới" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={e => setForm({ ...form, confirmPassword: e.target.value })} error={errors.confirmPassword} />
        </fieldset>
        <p className="text-xs">Ít nhất 8 ký tự, có chữ và số; tối đa 72 byte UTF-8. Khoảng trắng trong mật khẩu được giữ nguyên.</p>
        <button disabled={pending || wait > 0} className="w-full rounded-xl p-3 bg-[#849CA9] text-white disabled:opacity-50">{pending ? "Đang xử lý..." : wait > 0 ? `Thử lại sau ${wait}s` : "Đặt lại mật khẩu"}</button>
        <button type="button" onClick={() => send(true)} disabled={pending || wait > 0} className="w-full rounded-xl p-3 border disabled:opacity-50">{wait > 0 ? `Gửi lại sau ${wait}s` : "Gửi lại mã đặt lại mật khẩu"}</button>
      </form>
      <Link className="underline block text-center mt-5" to="/login" state={{ email: form.email.trim() }}>Quay lại đăng nhập</Link>
    </div>
  </div>;
}
