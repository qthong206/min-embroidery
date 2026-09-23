import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { safeReturnTo } from "../services/safeReturnTo";
import AuthCard from "../components/AuthCard";
import AuthFormField from "../components/AuthFormField";

export default function Login() {
  const { status, error: sessionError, login, loginGoogle, retryHydration, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(() => typeof location.state?.email === "string" ? location.state.email : "");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const error = (location.state?.emailVerified || location.state?.passwordReset) && !submitted ? null : sessionError;
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const wait = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const destination = safeReturnTo(location.state?.from);

  useEffect(() => {
    if (status === "authenticated") navigate(destination, { replace: true });
  }, [status, navigate, destination]);

  useEffect(() => {
    if (!waitUntil) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);

  const submit = async (event) => {
    event.preventDefault();
    if (status === "initializing" || wait > 0) return;
    setSubmitted(true);
    await login({ email, password });
    setPassword("");
  };

  const googleSubmit = async () => {
    if (status === "initializing" || status === "error" || googlePending || wait > 0) return;
    setSubmitted(true);
    setGooglePending(true);
    try {
      await loginGoogle();
    } finally {
      setGooglePending(false);
    }
  };

  useEffect(() => {
    if (error?.retryAfter) {
      // Schedule external clock state without persisting credentials or errors.
      const timer = setTimeout(() => {
        setNow(Date.now());
        setWaitUntil(Date.now() + error.retryAfter * 1000);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const messages = {
    INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
    EMAIL_NOT_VERIFIED: "Tài khoản chưa xác minh email. Vui lòng xác minh email trước khi đăng nhập.",
    ACCOUNT_DISABLED: "Tài khoản đã bị khóa.",
  };

  return (
    <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-16">
      <AuthCard title="Đăng nhập" subtitle="Chào mừng bạn quay lại với không gian thêu thủ công." showBrand={false}>
        {location.state?.passwordReset && !submitted && (
          <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.
          </p>
        )}

        {location.state?.emailVerified && !submitted && (
          <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl mb-4 text-center font-medium">
            Xác minh email thành công. Bạn có thể đăng nhập.
          </p>
        )}

        {error?.code === "EMAIL_NOT_VERIFIED" && error.source !== "google" && (
          <Link
            className="text-xs text-[#849CA9] hover:text-[#332E29] underline underline-offset-4 block text-center mb-4 font-medium"
            to="/verify-email"
            state={{ email: email.trim() }}
          >
            Xác minh email ngay →
          </Link>
        )}

        {error && (
          <p
            role={error.cancelled ? "status" : "alert"}
            className={`text-xs px-4 py-2.5 rounded-2xl mb-4 text-center border font-medium ${
              error.cancelled
                ? "bg-[#EBE7E0] text-[#7A7369] border-[#DED9D0]"
                : "bg-[#D48A7A]/15 text-[#A05A4A] border-[#D48A7A]/30"
            }`}
          >
            {error.source === "google" ? error.message : messages[error.code] || error.message}
          </p>
        )}

        {status === "error" ? (
          <div className="space-y-3 pt-2">
            <button
              onClick={retryHydration}
              className="w-full py-3 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-xs font-bold uppercase tracking-wider shadow-md transition-all"
            >
              Thử lại kết nối
            </button>
            <button
              onClick={logout}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#EBE7E0] hover:bg-[#DED9D0] text-[#D48A7A] text-xs font-bold uppercase tracking-wider transition-all"
            >
              Đăng xuất
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <AuthFormField
              name="email"
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error?.fieldErrors?.email}
            />

            <AuthFormField
              name="password"
              label="Mật khẩu"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error?.fieldErrors?.password}
            />

            <button
              type="submit"
              disabled={status === "initializing" || wait > 0}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-sm font-bold uppercase tracking-wider shadow-[0_8px_18px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {status === "initializing" ? "Đang kiểm tra phiên..." : wait > 0 ? `Thử lại sau ${wait}s` : "Đăng nhập"}
            </button>
          </form>
        )}

        <div className="relative my-6 text-center before:absolute before:inset-0 before:top-1/2 before:border-t before:border-[#DED9D0]/80">
          <span className="relative bg-[#ECE8E1] px-3 text-[10px] font-mono uppercase tracking-widest text-[#A39B8F]">
            Hoặc tiếp tục với
          </span>
        </div>

        <button
          type="button"
          onClick={googleSubmit}
          disabled={status === "initializing" || status === "error" || googlePending || wait > 0}
          className="w-full py-3 px-4 rounded-2xl bg-[#FDFCFB] hover:bg-[#F3EFEB] text-[#332E29] text-sm font-semibold border border-white/80 shadow-[4px_4px_12px_rgba(135,125,110,0.12),_-3px_-3px_8px_rgba(255,255,255,0.9)] hover:shadow-[2px_2px_6px_rgba(135,125,110,0.15)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
        >
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <span>{googlePending ? "Đang đăng nhập Google..." : "Đăng nhập bằng Google"}</span>
        </button>

        <Link
          to="/forgot-password"
          state={{ email: email.trim() }}
          className="text-xs text-[#7A7369] hover:text-[#849CA9] transition-colors block text-center mt-5 font-medium"
        >
          Quên mật khẩu?
        </Link>

        <div className="mt-6 pt-5 border-t border-[#DED9D0]/60 text-center">
          <Link
            to="/register"
            className="text-xs font-semibold text-[#849CA9] hover:text-[#332E29] transition-colors"
          >
            Chưa có tài khoản? <span className="underline underline-offset-4">Đăng ký ngay</span>
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
