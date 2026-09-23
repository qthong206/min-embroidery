import { NavLink } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { MapPinIcon, PackageIcon, UserIcon } from "./CustomerIcon";

const ACCOUNT_ITEMS = [
  { to: "/profile", label: "Thông tin tài khoản", Icon: UserIcon },
  { to: "/addresses", label: "Địa chỉ giao hàng", Icon: MapPinIcon },
  { to: "/orders", label: "Đơn hàng của tôi", Icon: PackageIcon },
];

export default function AccountCenterShell({ children }) {
  const { user } = useAuth();
  const initials = user?.fullName
    ? user.fullName.trim().split(/\s+/).map((word) => word[0]).slice(-2).join("").toUpperCase()
    : "ME";

  return (
    <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[90rem] w-full mx-auto flex-1 account-content">
      <section className="rounded-[2rem] sm:rounded-[2.5rem] bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] p-4 sm:p-6 border border-white/60 shadow-[8px_10px_28px_rgba(135,125,110,0.16)]">
        <div className="flex items-center gap-4 sm:gap-5">
          {user?.avatar ? (
            <img src={user.avatar} alt="Ảnh đại diện" className="h-14 w-14 sm:h-16 sm:w-16 rounded-full object-cover shadow-md" />
          ) : (
            <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] text-white flex items-center justify-center font-bold text-base sm:text-lg shadow-md">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#849CA9]">Trung tâm tài khoản</p>
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#332E29] truncate">{user?.fullName || "Khách hàng"}</h1>
            <p className="text-sm text-[#7A7369] truncate">{user?.email}</p>
          </div>
        </div>
      </section>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[15.5rem_minmax(0,1fr)] gap-5 lg:items-start">
        <nav aria-label="Quản lý tài khoản" className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-col gap-2 rounded-[1.75rem] bg-[#F3EFEB] p-2.5 border border-white/70 shadow-[5px_6px_18px_rgba(135,125,110,0.12)] lg:sticky lg:top-24">
          <p className="hidden lg:block px-3 pt-2 pb-1 text-xs font-bold uppercase tracking-[0.18em] text-[#849CA9]">
            Quản lý tài khoản
          </p>
          {ACCOUNT_ITEMS.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `flex items-center justify-center sm:justify-start gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-semibold ${
              isActive
                ? "bg-[#849CA9] text-white shadow-[0_5px_12px_rgba(132,156,169,0.28)]"
                : "text-[#5C554B] hover:bg-[#EBE7E0] hover:text-[#332E29]"
            }`}>
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <main className="account-panel-slot min-w-0 min-h-[36rem] lg:min-h-[46rem]">
          {children}
        </main>
      </div>
    </div>
  );
}
