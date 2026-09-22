import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthCard from "../components/AuthCard";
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

  useEffect(() => {
    if (error?.code === "EMAIL_DELIVERY_UNAVAILABLE") {
      navigate("/verify-email", {
        state: { email: form.email.trim(), registered: true, deliveryFailed: true },
      });
    }
  }, [error, form.email, navigate]);

  function submit(event) {
    event.preventDefault();
    const validation = registerErrors(form);
    setFields(validation);
    if (Object.keys(validation).length) return;
    run(
      () => authApi.register(form),
      () => navigate("/verify-email", { state: { email: form.email.trim(), registered: true } })
    );
  }

  return (
    <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-16">
      <AuthCard title="Đăng ký tài khoản" showBrand={false}>
        {error && (
          <p role="alert" className="text-xs text-[#A05A4A] bg-[#D48A7A]/15 border border-[#D48A7A]/30 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            {registrationMessage(error)}
          </p>
        )}

        {error?.code === "EMAIL_DELIVERY_UNAVAILABLE" && (
          <Link
            className="text-xs text-[#849CA9] hover:text-[#332E29] underline underline-offset-4 block text-center mb-4 font-medium"
            to="/verify-email"
            state={{ email: form.email.trim() }}
          >
            Xác minh email / Gửi lại mã →
          </Link>
        )}

        <form onSubmit={submit} noValidate className="space-y-4">
          <fieldset disabled={pending} className="space-y-4">
            {[
              ["fullName", "Họ tên", "text", "name"],
              ["email", "Email", "email", "email"],
              ["password", "Mật khẩu", "password", "new-password"],
              ["confirmPassword", "Xác nhận mật khẩu", "password", "new-password"],
            ].map(([name, label, type, autoComplete]) => (
              <AuthFormField
                key={name}
                name={name}
                label={label}
                type={type}
                autoComplete={autoComplete}
                value={form[name]}
                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                error={errors[name]}
              />
            ))}
          </fieldset>

          <p className="text-[11px] text-[#7A7369] leading-relaxed pl-1">
            Ít nhất 8 ký tự, có chữ và số; tối đa 72 byte UTF-8. Khoảng trắng trong mật khẩu được giữ nguyên.
          </p>

          <button
            type="submit"
            disabled={pending || wait > 0}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-sm font-bold uppercase tracking-wider shadow-[0_8px_18px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {pending ? "Đang đăng ký..." : wait > 0 ? `Thử lại sau ${wait}s` : "Đăng ký"}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#DED9D0]/60 text-center">
          <Link
            className="text-xs font-semibold text-[#849CA9] hover:text-[#332E29] transition-colors"
            to="/login"
            state={{ email: form.email.trim() }}
          >
            Đã có tài khoản? <span className="underline underline-offset-4">Đăng nhập</span>
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
