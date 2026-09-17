import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthFormField from "../components/AuthFormField";
import { authApi } from "../services/authApi";
import { registerErrors, registrationMessage } from "../services/registration";
import { useAuthFormRequest } from "../hooks/useAuthFormRequest";
export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: "", email: "", password: "", confirmPassword: "" });
  const [fields, setFields] = useState({});
  const { pending, error, wait, run } = useAuthFormRequest();
  const errors = { ...error?.fieldErrors, ...fields };
  function submit(event) {
    event.preventDefault();
    const validation = registerErrors(form); setFields(validation);
    if (Object.keys(validation).length) return;
    run(() => authApi.register(form), () => navigate("/verify-email", { state: { email: form.email.trim(), registered: true } }));
  }
  return <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-12">
    <div className="w-full max-w-md bg-[#F3EFEB] rounded-3xl p-8 shadow-lg">
      <h1 className="font-serif text-2xl text-center mb-6">Đăng ký</h1>
      {error && <p role="alert" className="text-red-700 text-sm mb-4">{registrationMessage(error)}</p>}
      {error?.code === "EMAIL_DELIVERY_UNAVAILABLE" && <Link className="underline block mb-4" to="/verify-email" state={{ email: form.email.trim() }}>Xác minh email / Gửi lại mã</Link>}
      <form onSubmit={submit} noValidate className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          {[["fullName", "Họ tên", "text", "name"], ["email", "Email", "email", "email"], ["password", "Mật khẩu", "password", "new-password"], ["confirmPassword", "Xác nhận mật khẩu", "password", "new-password"]].map(([name, label, type, autoComplete]) =>
            <AuthFormField key={name} name={name} label={label} type={type} autoComplete={autoComplete} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} error={errors[name]} />)}
        </fieldset>
        <p className="text-xs">Ít nhất 8 ký tự, có chữ và số; tối đa 72 byte UTF-8. Khoảng trắng trong mật khẩu được giữ nguyên.</p>
        <button disabled={pending || wait > 0} className="w-full rounded-xl p-3 bg-[#849CA9] text-white disabled:opacity-50">{pending ? "Đang đăng ký..." : wait > 0 ? `Thử lại sau ${wait}s` : "Đăng ký"}</button>
      </form>
      <Link className="underline block mt-5 text-center" to="/login" state={{ email: form.email.trim() }}>Đã có tài khoản? Đăng nhập</Link>
    </div>
  </div>;
}
