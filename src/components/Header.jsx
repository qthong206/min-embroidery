import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import { CheckIcon, LogOutIcon, PackageIcon, SettingsIcon, ShoppingCartIcon, UserIcon } from "./CustomerIcon";
import LogoutConfirmModal from "./LogoutConfirmModal";

export default function Header() {
  const navigate = useNavigate();
  const { totalQuantity, cartNoticeVersion, cartNoticeVisible } = useCart();
  const { user, status, error, logout, retryHydration } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    if (logoutPending) return;
    setLogoutPending(true);
    try {
      await logout();
      setLogoutConfirmOpen(false);
      navigate("/");
    } finally {
      setLogoutPending(false);
    }
  };

  const initials = user?.fullName
    ? user.fullName.split(" ").map(w => w[0]).slice(-2).join("").toUpperCase()
    : "?";

  return (
    <>
    <nav className="fixed w-full top-0 z-50 bg-[#EBE7E0]/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-20 flex items-center justify-between gap-3 sm:gap-5">

        <Link to="/" aria-label="MIN EMBROIDERY — về trang chủ" className="text-sm sm:text-base lg:text-xl font-serif font-bold tracking-[0.12em] sm:tracking-[0.16em] lg:tracking-[0.2em] text-[#332E29] whitespace-nowrap transition-colors hover:text-[#627F8C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-4 focus-visible:ring-offset-[#EBE7E0]">
          <span className="sm:hidden">MIN</span>
          <span className="hidden sm:inline">MIN EMBROIDERY</span>
        </Link>

        <div className="flex items-center ml-auto gap-1 sm:gap-4 text-sm font-medium text-[#7A7369] min-w-0">

          {status === "initializing" && <span role="status">Đang kiểm tra phiên...</span>}
          {status === "error" && <button onClick={retryHydration}>Thử lại kết nối</button>}
          {status === "anonymous" && (
            <button
              onClick={() => navigate("/login")}
              className="px-4 py-2 rounded-2xl text-sm font-medium text-[#7A7369] hover:text-[#849CA9] hover:bg-[#DED9D0]/40 transition-all"
            >
              Đăng nhập
            </button>
          )}

          {status === "authenticated" && user && (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen(v => !v)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-2xl hover:bg-[#DED9D0]/40 transition-all"
              >
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt="avatar"
                    className="w-8 h-8 rounded-full object-cover shadow-[2px_2px_6px_rgba(0,0,0,0.1)]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] flex items-center justify-center text-white text-[11px] font-bold shadow-[2px_2px_6px_rgba(132,156,169,0.3)]">
                    {initials}
                  </div>
                )}
                <span className="text-sm font-medium text-[#332E29] max-w-[100px] truncate hidden sm:block">
                  {user.fullName?.split(" ").slice(-1)[0]}
                </span>
                <svg className={`w-3 h-3 text-[#A39B8F] transition-transform ${dropdownOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 bg-[#F3EFEB] rounded-[1.5rem] shadow-[10px_12px_30px_rgba(135,125,110,0.2),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60 overflow-hidden animate-fadeIn">

                  <div className="px-4 py-3 border-b border-[#DED9D0]/60">
                    <p className="text-sm font-bold text-[#332E29] truncate">{user.fullName}</p>
                    <p className="text-sm text-[#7A7369] truncate">{user.email}</p>
                  </div>

                  <div className="py-2">
                    <button
                      onClick={() => { navigate("/profile"); setDropdownOpen(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] hover:text-[#332E29] transition-colors flex items-center gap-2.5"
                    >
                      <UserIcon className="text-[#849CA9] flex-shrink-0" /> Tài khoản của tôi
                    </button>
                    <button
                      onClick={() => { navigate("/orders"); setDropdownOpen(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] hover:text-[#332E29] transition-colors flex items-center gap-2.5"
                    >
                      <PackageIcon className="text-[#849CA9] flex-shrink-0" /> Đơn hàng của tôi
                    </button>
                    {user.role === "ADMIN" && (
                      <button
                        onClick={() => { navigate("/admin"); setDropdownOpen(false); }}
                        className="w-full text-left px-4 py-2.5 text-sm text-[#849CA9] font-bold hover:bg-[#EBE7E0] hover:text-[#708A96] transition-colors flex items-center gap-2.5"
                      >
                        <SettingsIcon className="text-[#849CA9] flex-shrink-0" /> Quản trị
                      </button>
                    )}
                  </div>

                  <div className="border-t border-[#DED9D0]/60 py-2">
                    <button
                      onClick={() => { setDropdownOpen(false); setLogoutConfirmOpen(true); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#D48A7A] hover:bg-[#D48A7A]/10 transition-colors flex items-center gap-2.5"
                    >
                      <LogOutIcon className="text-[#849CA9] flex-shrink-0" /> Đăng xuất
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {status === "anonymous" && ["SESSION_EXPIRED", "LOGOUT_UNCONFIRMED"].includes(error?.code) && <span role="status" className="text-xs max-w-60">{error.message}</span>}
          <div className="relative">
            <button type="button" onClick={() => navigate("/cart")} aria-label="Mở giỏ hàng"
              className="relative flex items-center gap-2 px-3 sm:px-4 py-2 bg-[#DED9D0]/50 rounded-full hover:bg-[#849CA9] hover:text-white transition-all shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),inset_-2px_-2px_5px_rgba(255,255,255,0.5)]">
              <ShoppingCartIcon size={18} />
              <span className="hidden sm:inline">Giỏ hàng</span>
            {totalQuantity > 0 && (
              <span className="absolute -top-1 -right-1 bg-[#849CA9] text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full shadow-md animate-fadeIn">
                {totalQuantity}
              </span>
            )}
            </button>
            {cartNoticeVisible && (
              <div key={cartNoticeVersion} role="status" className="fixed left-3 right-3 top-20 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-64 flex items-center gap-2.5 rounded-2xl bg-[#F3EFEB] border border-white/80 px-4 py-3 text-sm font-semibold text-[#332E29] shadow-[8px_10px_28px_rgba(80,70,60,0.22)] animate-fadeIn">
                <CheckIcon className="text-[#849CA9] flex-shrink-0" size={20} />
                Đã thêm vào giỏ hàng
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
    <LogoutConfirmModal
      open={logoutConfirmOpen}
      pending={logoutPending}
      onCancel={() => setLogoutConfirmOpen(false)}
      onConfirm={handleLogout}
    />
    </>
  );
}
