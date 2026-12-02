import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { isUserAdmin } from "../services/adminAccess.js";

export default function RequireAdmin() {
  const { status, user, error, retryHydration, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (status === "initializing") {
    return (
      <div className="pt-28 p-6 text-center text-[#7A7369]" role="status">
        <span className="animate-spin inline-block text-2xl mr-2">⏳</span>
        Đang kiểm tra quyền truy cập...
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="pt-28 p-6 text-center text-[#D48A7A]" role="alert">
        <p>{error?.message || "Lỗi kiểm tra phiên đăng nhập."}</p>
        <button onClick={retryHydration} className="m-3 underline text-[#849CA9]">Thử lại</button>
        <button onClick={logout} className="m-3 underline text-[#D48A7A]">Đăng xuất</button>
      </div>
    );
  }

  if (status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;
  }

  if (!isUserAdmin(user)) {
    return (
      <div className="pt-28 pb-16 px-4 max-w-lg mx-auto text-center animate-fadeIn">
        <div className="p-8 bg-[#F3EFEB] rounded-3xl border border-white/60 shadow-[8px_10px_25px_rgba(135,125,110,0.18)] space-y-4">
          <span className="text-4xl">🚫</span>
          <h2 className="text-xl font-serif text-[#332E29] font-bold">Không có quyền truy cập</h2>
          <p className="text-xs text-[#A39B8F]">
            Trang này chỉ dành cho Quản trị viên (Admin). Bạn không có quyền truy cập khu vực này.
          </p>
          <button
            onClick={() => navigate("/")}
            className="px-6 py-2.5 rounded-2xl bg-[#849CA9] text-white text-xs font-bold hover:bg-[#708A96] transition-all shadow-md"
          >
            Về trang chủ
          </button>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
