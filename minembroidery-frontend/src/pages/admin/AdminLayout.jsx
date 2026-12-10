import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { ADMIN_NAV_ITEMS } from "../../services/adminNavConfig";
import { BotIcon, ChartIcon, CloseIcon, MenuIcon, PackageIcon, ProductIcon, RulerIcon, SparklesIcon, TagIcon, UsersIcon, WalletIcon } from "../../components/CustomerIcon";

const NAV_ICONS = {
  orders: PackageIcon,
  products: ProductIcon,
  categories: TagIcon,
  sizes: RulerIcon,
  customers: UsersIcon,
  expenses: WalletIcon,
  dashboard: ChartIcon,
  recommendations: SparklesIcon,
  chatbot: BotIcon,
};

export default function AdminLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Derive initials from full name or default to AD
  const initials = user?.fullName
    ? user.fullName
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .slice(-2)
        .join("")
        .toUpperCase()
    : "AD";

  const closeMobileMenu = () => setMobileMenuOpen(false);

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  return (
    <div className="admin-typography h-dvh overflow-hidden bg-[#EBE7E0] text-[#332E29] font-sans antialiased flex flex-col p-3 sm:p-5 gap-4">
      {/* ── TOP BAR ON MOBILE / TABLET ── */}
      <header className="lg:hidden shrink-0 flex items-center justify-between px-5 py-3.5 rounded-3xl bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] shadow-[8px_10px_25px_rgba(135,125,110,0.18)]">
        <div className="flex items-center gap-2.5">
          <div className="flex gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#849CA9]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#A39B8F]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#DED9D0]" />
          </div>
          <div>
            <h1 className="font-sans text-sm font-bold tracking-widest text-[#332E29] uppercase">
              Min Embroidery
            </h1>
            <p className="text-xs text-[#849CA9] font-semibold tracking-wider uppercase">
              Quản trị
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="p-2 rounded-xl bg-[#F3EFEB] border border-white/60 text-[#332E29] text-base shadow-sm hover:bg-[#E2DACF] transition-all"
          aria-label="Toggle Navigation Menu"
        >
          {mobileMenuOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
        </button>
      </header>

      {/* ── MAIN WORKSPACE (SIDEBAR + CONTENT) ── */}
      <div className="flex-1 flex gap-5 min-h-0 relative">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            onClick={closeMobileMenu}
            className="lg:hidden fixed inset-0 z-40 bg-white/40 backdrop-blur-[3px] transition-opacity"
            aria-hidden="true"
          />
        )}

        {/* ── SIDEBAR ── */}
        <aside
          className={`
            fixed lg:static top-0 bottom-0 left-0 z-50
            w-[250px] lg:h-full flex-shrink-0 flex flex-col rounded-[2.5rem] p-5
            bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
            shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)]
            overflow-y-auto lg:overflow-hidden transition-transform duration-300 ease-in-out
            ${mobileMenuOpen ? "translate-x-0 m-3 max-h-[calc(100dvh-24px)]" : "-translate-x-full lg:translate-x-0"}
          `}
        >
          {/* Brand Header */}
          <div className="text-center mb-5 pb-4 border-b border-[#A39B8F]/20 relative">
            <div className="flex justify-center gap-1 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#849CA9]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#A39B8F]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#DED9D0]" />
            </div>
            <h2 className="admin-sidebar-brand font-serif text-sm tracking-[0.15em] text-[#332E29] font-bold uppercase">
              Min Embroidery
            </h2>
            <p className="text-xs tracking-[0.2em] uppercase text-[#849CA9] font-bold mt-0.5">
              Quản trị
            </p>
          </div>

          {/* Nav items */}
          <nav className="flex flex-col gap-1 flex-1">
            <span className="text-xs font-bold tracking-[0.2em] uppercase text-[#A39B8F] px-3 pb-1">
              Quản lý
            </span>
            {ADMIN_NAV_ITEMS.map((item) => {
              const active = pathname.startsWith(item.path);
              const NavIcon = NAV_ICONS[item.icon] || PackageIcon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={closeMobileMenu}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-[1.2rem] text-sm font-medium transition-all duration-200 relative ${
                    active
                      ? "text-[#332E29] font-bold bg-[#F3EFEB] shadow-[inset_3px_3px_8px_rgba(0,0,0,0.06),inset_-3px_-3px_8px_rgba(255,255,255,0.85)]"
                      : "text-[#7A7369] hover:bg-[#DED9D0]/50 hover:text-[#332E29] hover:pl-4.5"
                  }`}
                >
                  <NavIcon size={18} className="text-[#849CA9] flex-shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {active && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#849CA9] flex-shrink-0" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Footer Area: User identity + Link to Store */}
          <div className="mt-4 pt-4 border-t border-[#A39B8F]/20 space-y-3">
            {/* User Identity */}
            <div className="flex items-center gap-3 px-2 py-1.5 rounded-2xl bg-[#F3EFEB]/60">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] flex items-center justify-center text-[10px] font-bold text-white shadow-[0_3px_8px_rgba(132,156,169,0.3)] flex-shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#332E29] truncate leading-tight">
                  {user?.fullName || "Quản trị viên"}
                </p>
                <p className="text-xs text-[#849CA9] font-bold uppercase tracking-wider mt-0.5">
                  Admin
                </p>
              </div>
            </div>

            {/* Link back to store */}
            <Link
              to="/"
              onClick={closeMobileMenu}
              className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl text-xs font-semibold text-[#7A7369] hover:text-[#332E29] hover:bg-[#DED9D0]/40 transition-colors border border-[#A39B8F]/30"
            >
              <span>←</span> Về cửa hàng
            </Link>
          </div>
        </aside>

        {/* ── MAIN CONTENT CONTAINER ── */}
        <main className="flex-1 min-h-0 rounded-[2.5rem] lg:rounded-[3rem] p-3 sm:p-5 relative overflow-hidden bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex flex-col min-w-0">
          <div data-admin-scroll-container className="admin-content relative z-10 w-full min-h-0 flex-1 bg-[#ECE8E1] rounded-[2rem] lg:rounded-[2.5rem] overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-6 lg:p-8 shadow-[inset_15px_15px_30px_rgba(125,115,100,0.3),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
