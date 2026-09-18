import { useState, useEffect, useRef } from "react";
import { adminCustomerApi } from "../../services/adminCustomerApi";
import { apiError } from "../../services/apiError";
import { createAdminCustomersSession } from "../../services/createAdminCustomersSession";

function formatDate(isoString) {
  if (!isoString) return "—";
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

function formatMoney(amount) {
  if (amount == null) return "0đ";
  return `${Number(amount).toLocaleString("vi-VN")}đ`;
}

import {
  CUSTOMER_STATUS_CONFIG,
  CUSTOMER_STATUS_FILTER_OPTIONS,
  AUTH_PROVIDER_LABEL,
} from "../../services/customerStatusConfig";

export {
  CUSTOMER_STATUS_CONFIG,
  CUSTOMER_STATUS_FILTER_OPTIONS,
  AUTH_PROVIDER_LABEL,
};

function StatusBadge({ status }) {
  const cfg = CUSTOMER_STATUS_CONFIG[status] || {
    label: status || "—",
    colorClass: "bg-gray-100 text-gray-700 border border-gray-200",
    dotClass: "bg-gray-400",
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${cfg.colorClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

function CustomerDetailModal({
  detail,
  loading,
  error,
  isUpdating,
  updateError,
  successMessage,
  onClose,
  onUpdateStatus,
}) {
  const [confirmStatus, setConfirmStatus] = useState(null);

  if (!detail && !loading && !error) return null;

  const customer = detail?.customer || detail;
  const addressCount = detail?.addressCount ?? 0;

  const isPending = customer?.status === "PENDING_VERIFICATION";
  const isActive = customer?.status === "ACTIVE";
  const isDisabled = customer?.status === "DISABLED";

  const handleStatusSubmit = (targetStatus) => {
    if (!customer?.id) return;
    onUpdateStatus(customer.id, targetStatus);
    setConfirmStatus(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/40 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div
        className="bg-[#F3EFEB] rounded-[2rem] w-full max-w-xl max-h-[90vh] flex flex-col shadow-[12px_16px_45px_rgba(135,125,110,0.35)] border border-white/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-[#DED9D0]/70 flex items-center justify-between gap-3 bg-[#EBE7E0]">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#849CA9]">
              Hồ sơ khách hàng
            </span>
            <h3 className="text-xl font-serif text-[#332E29]">
              {customer ? customer.fullName || "Khách hàng" : "Đang tải..."}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/70 hover:bg-white text-[#7A7369] flex items-center justify-center transition-all shadow-sm"
          >
            ✕
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="h-48 flex items-center justify-center text-[#7A7369]">
              <div className="w-6 h-6 border-2 border-[#849CA9] border-t-transparent rounded-full animate-spin mr-3" />
              Đang tải thông tin khách hàng...
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-red-50 text-red-700 border border-red-200 text-sm">
              {error}
            </div>
          ) : customer ? (
            <>
              {/* Profile Card */}
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#EBE7E0]/60 border border-[#DED9D0]/50">
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] flex items-center justify-center text-xl font-bold text-white shadow-md flex-shrink-0">
                  {(customer.fullName || "?").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-base font-bold text-[#332E29] truncate">
                      {customer.fullName}
                    </p>
                    <StatusBadge status={customer.status} />
                  </div>
                  <p className="text-xs text-[#7A7369] font-mono mt-0.5">{customer.email || "—"}</p>
                  <p className="text-xs text-[#7A7369] font-mono">{customer.phone || "—"}</p>
                </div>
              </div>

              {/* Status Update Messages */}
              {successMessage && (
                <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
                  {successMessage}
                </div>
              )}
              {updateError && (
                <div className="p-3 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs">
                  {updateError}
                </div>
              )}

              {/* Information Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-white/70 border border-[#DED9D0]/40">
                  <span className="text-[#849CA9] uppercase tracking-wider font-semibold block mb-1">
                    Phương thức đăng ký
                  </span>
                  <span className="text-[#332E29] font-medium">
                    {AUTH_PROVIDER_LABEL[customer.authProvider] || customer.authProvider || "—"}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-white/70 border border-[#DED9D0]/40">
                  <span className="text-[#849CA9] uppercase tracking-wider font-semibold block mb-1">
                    Xác minh Email
                  </span>
                  <span className={`font-medium ${customer.emailVerified ? "text-emerald-700" : "text-amber-700"}`}>
                    {customer.emailVerified ? "✓ Đã xác minh" : "Chưa xác minh"}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-white/70 border border-[#DED9D0]/40">
                  <span className="text-[#849CA9] uppercase tracking-wider font-semibold block mb-1">
                    Ngày đăng ký
                  </span>
                  <span className="text-[#332E29] font-medium">
                    {formatDate(customer.createdAt)}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-white/70 border border-[#DED9D0]/40">
                  <span className="text-[#849CA9] uppercase tracking-wider font-semibold block mb-1">
                    Địa chỉ đã lưu
                  </span>
                  <span className="text-[#332E29] font-mono font-bold text-sm">
                    {addressCount}
                  </span>
                </div>
              </div>

              {/* Order & Spend Metrics */}
              <div className="p-4 rounded-2xl bg-white/80 border border-[#DED9D0]/60 space-y-3">
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#849CA9] block">
                  Thống kê mua sắm
                </span>
                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#DED9D0]/40 text-center">
                  <div>
                    <span className="text-[10px] text-[#7A7369] block">Tổng đơn hàng</span>
                    <span className="font-mono font-bold text-sm text-[#332E29]">
                      {customer.orderCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#7A7369] block">Đơn hoàn tất</span>
                    <span className="font-mono font-bold text-sm text-[#2E7D32]">
                      {customer.completedOrderCount ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#7A7369] block">Chi tiêu từ đơn hoàn tất</span>
                    <span className="font-mono font-bold text-sm text-[#849CA9]">
                      {formatMoney(customer.completedSpent)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Account Status Management Section */}
              <div className="p-4 rounded-2xl bg-[#EBE7E0]/50 border border-[#DED9D0]/50 space-y-3">
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#849CA9] block">
                  Quản lý trạng thái tài khoản
                </span>

                {isPending ? (
                  <div className="text-xs text-[#E65100] bg-[#FFF3E0] p-3 rounded-xl border border-[#FFE0B2]">
                    Tài khoản đang chờ xác minh email. Quản trị viên không thể thay đổi trạng thái lúc này.
                  </div>
                ) : confirmStatus ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                    <p className="text-xs text-amber-900 font-medium">
                      {confirmStatus === "DISABLED"
                        ? "Bạn có chắc muốn vô hiệu hóa tài khoản này? Khách hàng sẽ bị đăng xuất ngay lập tức và không thể đăng nhập."
                        : "Bạn có chắc muốn kích hoạt lại tài khoản này? Khách hàng sẽ có thể đăng nhập lại vào hệ thống."}
                    </p>
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmStatus(null)}
                        disabled={isUpdating}
                        className="px-3 py-1.5 rounded-xl text-xs text-[#7A7369] hover:bg-black/5"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusSubmit(confirmStatus)}
                        disabled={isUpdating}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm ${
                          confirmStatus === "DISABLED" ? "bg-[#C62828] hover:bg-[#B71C1C]" : "bg-[#2E7D32] hover:bg-[#1B5E20]"
                        }`}
                      >
                        {isUpdating ? "Đang xử lý..." : "Xác nhận"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#7A7369]">
                      {isActive ? "Tài khoản hiện đang hoạt động bình thường." : "Tài khoản hiện đang bị vô hiệu hóa."}
                    </span>
                    {isActive && (
                      <button
                        type="button"
                        onClick={() => setConfirmStatus("DISABLED")}
                        disabled={isUpdating}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#C62828] border border-[#FFCDD2] hover:bg-[#FFEBEE] transition-colors"
                      >
                        Vô hiệu hóa tài khoản
                      </button>
                    )}
                    {isDisabled && (
                      <button
                        type="button"
                        onClick={() => setConfirmStatus("ACTIVE")}
                        disabled={isUpdating}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#2E7D32] border border-[#C8E6C9] hover:bg-[#E8F5E9] transition-colors"
                      >
                        Kích hoạt lại
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-[#DED9D0]/70 flex justify-end bg-[#EBE7E0]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-medium text-[#7A7369] hover:bg-black/5 transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminCustomers() {
  const [session] = useState(() =>
    createAdminCustomersSession({
      adminCustomerService: adminCustomerApi,
      normalizeError: apiError,
    })
  );

  const [state, setState] = useState(session.getSnapshot);
  const [searchInput, setSearchInput] = useState("");
  const debounceTimerRef = useRef(null);

  useEffect(() => {
    const unsubscribe = session.subscribe(() => {
      setState(session.getSnapshot());
    });
    session.loadCustomers();
    return () => unsubscribe();
  }, [session]);

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchInput(val);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      session.setQuery(val);
    }, 400);
  };

  const handleStatusChange = (e) => {
    session.setStatusFilter(e.target.value);
  };

  const {
    customers,
    page,
    totalElements,
    totalPages,
    first,
    last,
    statusFilter,
    loading,
    error,
    selectedCustomer,
    detailLoading,
    detailError,
    updatingId,
    updateError,
    successMessage,
  } = state;

  return (
    <div className="p-4 sm:p-8 lg:p-10 animate-fadeIn space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DED9D0]/60 pb-6">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#849CA9] block mb-1">
            Quản trị khách hàng
          </span>
          <h1 className="text-3xl sm:text-4xl font-serif text-[#332E29] tracking-tight">
            Khách hàng
          </h1>
          <p className="text-xs text-[#7A7369] mt-1">
            Tổng khách hàng phù hợp bộ lọc: <span className="font-mono font-bold text-[#332E29]">{totalElements}</span>
          </p>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={handleStatusChange}
            className="bg-[#E9E4DB] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]"
          >
            {CUSTOMER_STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Tìm theo tên, email, SĐT..."
            value={searchInput}
            onChange={handleSearchChange}
            className="bg-[#E9E4DB] rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] w-full sm:w-64"
          />
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="h-64 flex items-center justify-center text-[#7A7369] font-serif italic">
          <div className="w-6 h-6 border-2 border-[#849CA9] border-t-transparent rounded-full animate-spin mr-3" />
          Đang tải danh sách khách hàng...
        </div>
      ) : error ? (
        <div className="p-6 rounded-[2rem] bg-red-50 text-red-700 border border-red-200 text-center space-y-3">
          <p className="text-sm">{error}</p>
          <button
            type="button"
            onClick={() => session.loadCustomers()}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all shadow-sm"
          >
            Thử lại
          </button>
        </div>
      ) : customers.length === 0 ? (
        <div className="p-12 rounded-[2rem] bg-white/40 border border-dashed border-[#DED9D0] text-center text-[#7A7369] space-y-2">
          <p className="text-base font-serif">Không tìm thấy khách hàng nào</p>
          <p className="text-xs text-[#A39B8F]">
            Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn bộ lọc trạng thái.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table Layout */}
          <div className="hidden md:block bg-white/70 rounded-[2rem] border border-white/80 shadow-[6px_6px_20px_rgba(135,125,110,0.12)] overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#DED9D0]/70 bg-[#EBE7E0]/60 text-[#7A7369] uppercase tracking-wider font-semibold text-[10px]">
                  <th className="py-4 px-6">Khách hàng</th>
                  <th className="py-4 px-4">Trạng thái</th>
                  <th className="py-4 px-4">Phương thức</th>
                  <th className="py-4 px-4 text-center">Đơn hàng</th>
                  <th className="py-4 px-4 text-right">Chi tiêu từ đơn hoàn tất</th>
                  <th className="py-4 px-6 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED9D0]/40">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[#EBE7E0]/30 transition-colors group cursor-pointer"
                    onClick={() => session.selectCustomer(c.id)}
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] flex items-center justify-center text-xs font-bold text-white shadow-sm flex-shrink-0">
                          {(c.fullName || "?").charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#332E29] text-sm truncate">{c.fullName || "—"}</p>
                          <p className="text-[#7A7369] text-[11px] font-mono truncate">{c.email || "—"}</p>
                          <p className="text-[#A39B8F] text-[10px] font-mono truncate">{c.phone || "—"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-4 px-4 text-[#7A7369]">
                      {AUTH_PROVIDER_LABEL[c.authProvider] || c.authProvider || "—"}
                    </td>
                    <td className="py-4 px-4 text-center font-mono font-bold text-[#332E29]">
                      {c.orderCount ?? 0}
                    </td>
                    <td className="py-4 px-4 text-right font-mono font-bold text-[#849CA9]">
                      {formatMoney(c.completedSpent)}
                    </td>
                    <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => session.selectCustomer(c.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#EBE7E0] hover:bg-[#DED9D0] text-[#332E29] font-medium text-xs transition-colors shadow-sm"
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Grid Layout */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 md:hidden">
            {customers.map((c) => (
              <div
                key={c.id}
                onClick={() => session.selectCustomer(c.id)}
                className="bg-white/80 rounded-[1.75rem] p-4 border border-white/80 shadow-[4px_4px_15px_rgba(135,125,110,0.12)] space-y-3 cursor-pointer hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] flex items-center justify-center text-sm font-bold text-white shadow-sm flex-shrink-0">
                      {(c.fullName || "?").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-[#332E29] text-sm truncate">{c.fullName}</p>
                      <p className="text-[#7A7369] text-[11px] font-mono truncate">{c.email || "—"}</p>
                    </div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                <div className="pt-2 border-t border-[#DED9D0]/50 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#A39B8F] uppercase block">Đơn hàng</span>
                    <span className="font-mono font-bold text-[#332E29]">{c.orderCount ?? 0}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#A39B8F] uppercase block">Chi tiêu từ đơn hoàn tất</span>
                    <span className="font-mono font-bold text-[#849CA9]">{formatMoney(c.completedSpent)}</span>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-[11px] text-[#7A7369] border-t border-[#DED9D0]/30">
                  <span>{AUTH_PROVIDER_LABEL[c.authProvider] || c.authProvider}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      session.selectCustomer(c.id);
                    }}
                    className="text-xs font-semibold text-[#849CA9] hover:underline"
                  >
                    Xem chi tiết →
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center justify-between pt-4 border-t border-[#DED9D0]/50 text-xs text-[#7A7369]">
            <span>
              Trang <strong className="text-[#332E29] font-mono">{page + 1}</strong> / <strong className="text-[#332E29] font-mono">{Math.max(totalPages, 1)}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={first || page <= 0}
                onClick={() => session.prevPage()}
                className="px-3 py-1.5 rounded-xl bg-[#EBE7E0] hover:bg-[#DED9D0] disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors"
              >
                ← Trang trước
              </button>
              <button
                type="button"
                disabled={last || (totalPages > 0 && page + 1 >= totalPages)}
                onClick={() => session.nextPage()}
                className="px-3 py-1.5 rounded-xl bg-[#EBE7E0] hover:bg-[#DED9D0] disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors"
              >
                Trang sau →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Detail Drawer / Modal */}
      {(selectedCustomer || detailLoading || detailError) && (
        <CustomerDetailModal
          detail={selectedCustomer}
          loading={detailLoading}
          error={detailError}
          isUpdating={updatingId !== null}
          updateError={updateError}
          successMessage={successMessage}
          onClose={() => session.closeDetail()}
          onUpdateStatus={(id, st) => session.updateCustomerStatus(id, st)}
        />
      )}
    </div>
  );
}
