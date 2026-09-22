import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import { buildProductSearchUrl } from "../services/createProductSearchService";

function HeaderSearch({ initialKeyword, onSearch }) {
  const [value, setValue] = useState(initialKeyword);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSearch(value); }} className="flex-1 max-w-md min-w-0 flex items-center bg-[#F3EFEB] rounded-full border border-white/60 shadow-inner">
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={100}
        aria-label="Tìm kiếm sản phẩm"
        placeholder="Tìm sản phẩm..."
        className="min-w-0 flex-1 bg-transparent py-2.5 pl-4 pr-2 text-xs sm:text-sm text-[#332E29] placeholder-[#A39B8F] focus:outline-none"
      />
      <button type="submit" aria-label="Tìm kiếm" className="px-3 sm:px-4 py-2.5 text-[#849CA9] hover:text-[#332E29] transition-colors">
        🔍
      </button>
    </form>
  );
}

export default function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const { totalQuantity } = useCart();
  const { user, status, error, logout, retryHydration } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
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

  const handleSearch = (keyword) => {
    navigate(buildProductSearchUrl(keyword, location.search, location.pathname === "/products"));
  };

  const handleLogout = async () => {
    await logout();
    setDropdownOpen(false);
    navigate("/");
  };

  const initials = user?.fullName
    ? user.fullName.split(" ").map(w => w[0]).slice(-2).join("").toUpperCase()
    : "?";

  return (
    <nav className="fixed w-full top-0 z-50 bg-[#EBE7E0]/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-20 flex items-center gap-3 sm:gap-5">

        <div onClick={() => navigate("/")} className="hidden md:block text-xl font-serif font-bold tracking-[0.2em] text-[#332E29] cursor-pointer whitespace-nowrap">
          MIN EMBROIDERY
        </div>

        <HeaderSearch
          key={`${location.pathname}:${location.search}`}
          initialKeyword={location.pathname === "/products" ? new URLSearchParams(location.search).get("keyword") || "" : ""}
          onSearch={handleSearch}
        />

        <div className="flex items-center gap-1 sm:gap-4 text-sm font-medium text-[#7A7369] flex-shrink-0">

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
                <span className="text-xs font-medium text-[#332E29] max-w-[100px] truncate hidden sm:block">
                  {user.fullName?.split(" ").slice(-1)[0]}
                </span>
                <svg className={`w-3 h-3 text-[#A39B8F] transition-transform ${dropdownOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 bg-[#F3EFEB] rounded-[1.5rem] shadow-[10px_12px_30px_rgba(135,125,110,0.2),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60 overflow-hidden animate-fadeIn">

                  <div className="px-4 py-3 border-b border-[#DED9D0]/60">
                    <p className="text-xs font-bold text-[#332E29] truncate">{user.fullName}</p>
                    <p className="text-[10px] text-[#A39B8F] truncate font-mono">{user.email}</p>
                  </div>

                  <div className="py-2">
                    <button
                      onClick={() => { navigate("/profile"); setDropdownOpen(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] hover:text-[#332E29] transition-colors flex items-center gap-2.5"
                    >
                      <span className="text-base">👤</span> Tài khoản của tôi
                    </button>
                    <button
                      onClick={() => { navigate("/orders"); setDropdownOpen(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] hover:text-[#332E29] transition-colors flex items-center gap-2.5"
                    >
                      <span className="text-base">📦</span> Đơn hàng của tôi
                    </button>
                    {user.role === "ADMIN" && (
                      <button
                        onClick={() => { navigate("/admin"); setDropdownOpen(false); }}
                        className="w-full text-left px-4 py-2.5 text-sm text-[#849CA9] font-bold hover:bg-[#EBE7E0] hover:text-[#708A96] transition-colors flex items-center gap-2.5"
                      >
                        <span className="text-base">⚙️</span> Quản trị
                      </button>
                    )}
                  </div>

                  <div className="border-t border-[#DED9D0]/60 py-2">
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#D48A7A] hover:bg-[#D48A7A]/10 transition-colors flex items-center gap-2.5"
                    >
                      <span className="text-base">↩</span> Đăng xuất
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {status === "anonymous" && ["SESSION_EXPIRED", "LOGOUT_UNCONFIRMED"].includes(error?.code) && <span role="status" className="text-xs max-w-60">{error.message}</span>}
          <div
            onClick={() => navigate("/cart")}
            className="relative p-2 bg-[#DED9D0]/50 rounded-full hover:bg-[#849CA9] hover:text-white transition-all cursor-pointer shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),inset_-2px_-2px_5px_rgba(255,255,255,0.5)]"
          >
            <span className="px-3">Giỏ hàng</span>
            {totalQuantity > 0 && (
              <span className="absolute -top-1 -right-1 bg-[#849CA9] text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full shadow-md animate-fadeIn">
                {totalQuantity}
              </span>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
