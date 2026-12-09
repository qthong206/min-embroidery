import { useState, useRef, useEffect, useCallback } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import { LogOutIcon, PackageIcon, SettingsIcon, ShoppingCartIcon, UserIcon, MapPinIcon } from "./CustomerIcon";
import LogoutConfirmModal from "./LogoutConfirmModal";
import MiniCart from "./MiniCart";
import MobileMenu from "./MobileMenu";

export default function Header() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { totalQuantity, cartNoticeVersion, cartNoticeVisible, cartNoticeItem, dismissCartNotice } = useCart();
  const { user, status, error, logout, retryHydration } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const dropdownRef = useRef(null);
  const accountTrigger = useRef(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const [scrolled, setScrolled] = useState(() => window.scrollY > 8);
  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 8);
    const resize = () => { if (window.innerWidth >= 768) closeMobile(); };
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", resize);
    return () => { window.removeEventListener("scroll", scroll); window.removeEventListener("resize", resize); };
  }, [closeMobile]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    const escape = (event) => {
      if (event.key === "Escape" && dropdownRef.current?.contains(document.activeElement)) {
        setDropdownOpen(false); accountTrigger.current?.focus();
      } else if (event.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", handleClickOutside); document.removeEventListener("keydown", escape); };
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
    <header className={`storefront-header fixed w-full top-0 z-50 ${scrolled ? "is-scrolled" : ""}`}>
      <div className="storefront-container h-20 flex items-center justify-between gap-3 sm:gap-5">

        <Link to="/" aria-label="MIN EMBROIDERY — về trang chủ" className="text-sm sm:text-base lg:text-xl font-serif font-bold tracking-[0.12em] sm:tracking-[0.16em] lg:tracking-[0.2em] text-[#332E29] whitespace-nowrap transition-colors hover:text-[#627F8C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-4 focus-visible:ring-offset-[#EBE7E0]">
          <span className="sm:hidden">MIN</span>
          <span className="hidden sm:inline">MIN EMBROIDERY</span>
        </Link>
        <button type="button" className="header-icon-button header-mobile-trigger" aria-label="Mở menu điều hướng" aria-expanded={mobileOpen} aria-controls="mobile-menu-panel" onClick={() => setMobileOpen(true)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>


        <nav className="header-desktop-nav" aria-label="Điều hướng chính">
          <NavLink to="/" end>Trang chủ</NavLink>
          <NavLink to="/products" className={({ isActive }) => isActive || pathname.startsWith("/product/") ? "active" : ""}>Sản phẩm</NavLink>
        </nav>
        <div className="header-actions flex items-center ml-auto gap-1 sm:gap-4 text-sm font-medium text-[#7A7369] min-w-0">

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
                ref={accountTrigger}
                aria-label="Menu tài khoản"
                aria-expanded={dropdownOpen}
                aria-controls="header-account-menu"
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
                <div id="header-account-menu" className="header-account-panel header-panel absolute right-0 top-full mt-2 w-60 overflow-hidden">

                  <div className="px-4 py-3 border-b border-[#DED9D0]/60">
                    <p className="text-sm font-bold text-[#332E29] truncate">{user.fullName}</p>
                    <p className="text-sm text-[#7A7369] truncate">{user.email}</p>
                  </div>

                  <div className="py-2">
                    <button
                      onClick={() => { navigate("/profile"); setDropdownOpen(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] hover:text-[#332E29] transition-colors flex items-center gap-2.5"
                    >
                      <UserIcon className="text-[#849CA9] flex-shrink-0" /> Thông tin tài khoản
                    </button>
                    <button
                      onClick={() => { navigate("/orders"); setDropdownOpen(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] hover:text-[#332E29] transition-colors flex items-center gap-2.5"
                    >
                      <PackageIcon className="text-[#849CA9] flex-shrink-0" /> Lịch sử mua hàng
                    </button>
                    <button type="button" onClick={() => { navigate("/addresses"); setDropdownOpen(false); }} className="w-full text-left px-4 py-2.5 text-sm text-[#7A7369] hover:bg-[#EBE7E0] flex items-center gap-2.5">
                      <MapPinIcon className="text-[#849CA9] flex-shrink-0" /> Địa chỉ giao hàng
                    </button>
                    {user.role === "ADMIN" && (
                      <button
                        onClick={() => { navigate("/admin"); setDropdownOpen(false); }}
                        className="w-full text-left px-4 py-2.5 text-sm text-[#849CA9] font-bold hover:bg-[#EBE7E0] hover:text-[#708A96] transition-colors flex items-center gap-2.5"
                      >
                        <SettingsIcon className="text-[#849CA9] flex-shrink-0" /> Trang quản trị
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
            <button type="button" onClick={() => { dismissCartNotice(); navigate("/cart"); }} aria-label={`Giỏ hàng, ${totalQuantity} sản phẩm`}
              className="header-cart-button flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full">
              <span className="header-cart-icon"><ShoppingCartIcon size={20} />
                {totalQuantity > 0 && <span key={totalQuantity} className="header-cart-badge" aria-hidden="true">{totalQuantity > 9 ? "9+" : totalQuantity}</span>}
              </span>
              <span className="header-cart-label hidden sm:inline">Giỏ hàng</span>
            </button>
            {status === "authenticated" && cartNoticeVisible && <MiniCart key={cartNoticeVersion} item={cartNoticeItem} totalQuantity={totalQuantity} onClose={dismissCartNotice} />}

          </div>
        </div>
      </div>
    </header>
    {mobileOpen && <MobileMenu user={user} status={status} onClose={closeMobile} onLogout={() => { closeMobile(); setLogoutConfirmOpen(true); }} />}
    <LogoutConfirmModal
      open={logoutConfirmOpen}
      pending={logoutPending}
      onCancel={() => setLogoutConfirmOpen(false)}
      onConfirm={handleLogout}
    />
    </>
  );
}
