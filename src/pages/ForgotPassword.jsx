import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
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
    const invalid = emailError(email); setFieldError(invalid);
    if (invalid) return;
    setSent(null);
    run(() => authApi.forgotPassword({ email }), data => setSent({ message: data.message, email: email.trim() }));
  }
  return <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-12">
    <div className="w-full max-w-md bg-[#F3EFEB] rounded-3xl p-8 shadow-lg">
      <h1 className="font-serif text-2xl text-center mb-6">Quên mật khẩu</h1>
      <p className="text-sm mb-4">Nhập email để yêu cầu mã đặt lại mật khẩu.</p>
      {sent && <p role="status" className="text-green-800 mb-4">{sent.message}</p>}
      {error && <p role="alert" className="text-red-700 text-sm mb-4">{recoveryMessage(error)}</p>}
      <form onSubmit={submit} noValidate className="space-y-4">
        <AuthFormField name="email" label="Email" type="email" autoComplete="email" value={email} disabled={pending} onChange={e => { setEmail(e.target.value); setSent(null); }} error={fieldError || error?.fieldErrors?.email} />
        <button disabled={pending || wait > 0} className="w-full rounded-xl p-3 bg-[#849CA9] text-white disabled:opacity-50">{pending ? "Đang xử lý..." : wait > 0 ? `Thử lại sau ${wait}s` : "Yêu cầu mã đặt lại mật khẩu"}</button>
      </form>
      {sent && <Link className="underline block text-center mt-5" to="/reset-password" state={{ email: sent.email }}>Tiếp tục đặt lại mật khẩu</Link>}
      <Link className="underline block text-center mt-5" to="/reset-password" state={{ email: email.trim() }}>Đã có mã? Đặt lại mật khẩu</Link>
      <Link className="underline block text-center mt-5" to="/login" state={{ email: email.trim() }}>Quay lại đăng nhập</Link>
    </div>
  </div>;
}
