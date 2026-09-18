import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { safeReturnTo } from "../services/safeReturnTo";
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
  useEffect(() => { if (status === "authenticated") navigate(destination, { replace: true }); }, [status, navigate, destination]);
  useEffect(() => {
    if (!waitUntil) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);
  const submit = async event => {
    event.preventDefault();
    if (status === "initializing" || wait > 0) return;
    setSubmitted(true);
    await login({ email, password });
    setPassword("");
  };
  const googleSubmit = async () => {
    if (status === "initializing" || status === "error" || googlePending || wait > 0) return;
    setSubmitted(true); setGooglePending(true);
    try { await loginGoogle(); } finally { setGooglePending(false); }
  };
  useEffect(() => {
    if (error?.retryAfter) {
      // Schedule external clock state without persisting credentials or errors.
      const timer = setTimeout(() => { setNow(Date.now()); setWaitUntil(Date.now() + error.retryAfter * 1000); }, 0);
      return () => clearTimeout(timer);
    }
  }, [error]);
  const messages = {
    INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
    EMAIL_NOT_VERIFIED: "Tài khoản chưa xác minh email. Vui lòng xác minh email trước khi đăng nhập.",
    ACCOUNT_DISABLED: "Tài khoản đã bị khóa.",
  };
  return <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 pt-28 pb-12">
    <div className="w-full max-w-md bg-[#F3EFEB] rounded-3xl p-8 shadow-lg">
      <h1 className="font-serif text-2xl text-center text-[#332E29] mb-2">MIN EMBROIDERY</h1>
      <h2 className="text-center text-lg mb-6">Đăng nhập</h2>
      {location.state?.passwordReset && !submitted && <p role="status" className="text-green-800 mb-4">Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.</p>}
      {location.state?.emailVerified && !submitted && <p role="status" className="text-green-800 mb-4">Xác minh email thành công. Bạn có thể đăng nhập.</p>}
      {error?.code === "EMAIL_NOT_VERIFIED" && error.source !== "google" && <Link className="underline block mb-4" to="/verify-email" state={{ email: email.trim() }}>Xác minh email</Link>}
      {error && <p role={error.cancelled ? "status" : "alert"} className={`${error.cancelled ? "text-[#7A7369]" : "text-red-700"} text-sm mb-4`}>{error.source === "google" ? error.message : messages[error.code] || error.message}</p>}
      {status === "error" ? <div><button onClick={retryHydration} className="underline mr-4">Thử lại kết nối</button><button onClick={logout} className="underline">Đăng xuất</button></div>
      : <form onSubmit={submit} className="space-y-4">
        <div><label htmlFor="email" className="block mb-1">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}
            className="w-full rounded-xl bg-white p-3" aria-invalid={!!error?.fieldErrors?.email} />
          {error?.fieldErrors?.email && <p className="text-red-700 text-sm">{error.fieldErrors.email}</p>}</div>
        <div><label htmlFor="password" className="block mb-1">Mật khẩu</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}
            className="w-full rounded-xl bg-white p-3" aria-invalid={!!error?.fieldErrors?.password} />
          {error?.fieldErrors?.password && <p className="text-red-700 text-sm">{error.fieldErrors.password}</p>}</div>
        <button type="submit" disabled={status === "initializing" || wait > 0} className="w-full rounded-xl p-3 bg-[#849CA9] text-white disabled:opacity-50">
          {status === "initializing" ? "Đang kiểm tra phiên..." : wait > 0 ? `Thử lại sau ${wait}s` : "Đăng nhập"}
        </button>
      </form>}
      <button type="button" onClick={googleSubmit} disabled={status === "initializing" || status === "error" || googlePending || wait > 0} className="w-full mt-5 p-3 rounded-xl border disabled:opacity-50">{googlePending ? "Đang đăng nhập Google..." : "Đăng nhập bằng Google"}</button>
      <Link to="/forgot-password" state={{ email: email.trim() }} className="underline block text-center mt-4">Quên mật khẩu?</Link>
      <Link to="/register" className="underline block text-center mt-4">Chưa có tài khoản? Đăng ký</Link>
    </div>
  </div>;
}
