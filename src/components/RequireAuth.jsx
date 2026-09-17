import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
export default function RequireAuth() {
  const { status, error, retryHydration, logout } = useAuth();
  const location = useLocation();
  if (status === "initializing") return <div className="pt-28 p-6" role="status">Đang kiểm tra phiên đăng nhập...</div>;
  if (status === "error") return <div className="pt-28 p-6" role="alert">
    <p>{error?.message}</p><button onClick={retryHydration} className="m-3 underline">Thử lại</button>
    <button onClick={logout} className="m-3 underline">Đăng xuất</button>
  </div>;
  if (status !== "authenticated") return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;
  return <Outlet />;
}
