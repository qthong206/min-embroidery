import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "../firebase/config";
import { useAuth } from "../contexts/AuthContext";
import api from "../services/api";

function toErrorMessage(err, fallback) {
  const data = err.response?.data;
  if (typeof data === "string") return data;
  if (data?.message) return data.message;
  return fallback;
}

export default function Login() {
  const navigate = useNavigate();
  const { login, user } = useAuth();

  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) navigate("/");
  }, [user]);

  const handleContinueWithPhone = (e) => {
    e.preventDefault();
    // TODO: xử lý đăng nhập/đăng ký qua SĐT + OTP (chưa triển khai)
    console.log("Tiếp tục với SĐT:", phone);
  };

  const handleGoogleLogin = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();
      const res = await api.post("/auth/firebase-login", { idToken });
      login(res.data);
      navigate("/");
    } catch (err) {
      setError(toErrorMessage(err, "Đăng nhập thất bại. Vui lòng thử lại."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EBE7E0] flex items-center justify-center px-4 py-20">
      <div className="w-full max-w-md">
        <div className="w-full bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] rounded-t-[8rem] rounded-b-[4rem] p-[16px]
                    shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)]">

          <div className="w-full bg-[#ECE8E1] rounded-t-[7.3rem] rounded-b-[3.4rem] px-8 pt-14 pb-12
                        shadow-[inset_25px_25px_45px_rgba(125,115,100,0.45),_inset_-4px_-4px_15px_rgba(255,255,255,1)]">

            <div className="text-center mb-10">
              <h1 className="text-3xl font-serif font-bold tracking-[0.25em] text-[#332E29]">
                MIN EMBROIDERY
              </h1>
              <p className="text-[11px] tracking-[0.2em] uppercase text-[#A39B8F] mt-2 font-mono">
                Nghệ thuật thêu tay tinh xảo
              </p>
            </div>

            <div className="flex justify-center gap-1.5 mb-8 opacity-40">
              <span className="w-1.5 h-1.5 rounded-full bg-[#849CA9]"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#A39B8F]"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#DED9D0]"></span>
            </div>

            <h2 className="text-xl font-serif text-[#332E29] text-center mb-6">
              Đăng nhập hoặc đăng ký
            </h2>

            {error && (
              <p className="text-xs text-[#D48A7A] text-center bg-[#D48A7A]/10 px-4 py-2 rounded-xl mb-5">
                {error}
              </p>
            )}

            {/* Nhập SĐT */}
            <form onSubmit={handleContinueWithPhone} className="space-y-4 mb-6">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-2">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912345678"
                  className="w-full bg-[#E9E4DB] rounded-2xl px-5 py-3.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] placeholder:text-[#C4BDB5]"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#849CA9] text-white font-bold text-sm py-3.5 rounded-2xl shadow-[0_8px_15px_rgba(132,156,169,0.3)] hover:bg-[#70A1B7] transition-all"
              >
                Tiếp tục
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-6">
              <div className="flex-1 h-px bg-[#DED9D0]"></div>
              <span className="text-[10px] text-[#A39B8F] uppercase tracking-widest">hoặc</span>
              <div className="flex-1 h-px bg-[#DED9D0]"></div>
            </div>

            {/* Nút Google */}
            <button
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full bg-white text-[#332E29] font-bold text-sm py-3.5 rounded-2xl shadow-[0_8px_15px_rgba(0,0,0,0.08)] hover:shadow-[0_8px_20px_rgba(0,0,0,0.12)] transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-3 border border-[#DED9D0]"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-[#849CA9]/50 border-t-[#849CA9] rounded-full animate-spin"></span>
                  Đang đăng nhập...
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  Đăng nhập bằng Google
                </>
              )}
            </button>

          </div>
        </div>

        <div className="text-center mt-6">
          <button onClick={() => navigate("/")} className="text-xs text-[#A39B8F] hover:text-[#849CA9] transition-colors">
            ← Quay lại trang chủ
          </button>
        </div>
      </div>
    </div>
  );
}