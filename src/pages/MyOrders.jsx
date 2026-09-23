import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { orderApi } from "../services/orderApi";
import { apiError } from "../services/apiError";
import { createMyOrdersSession } from "../services/createMyOrdersSession";
import { reviewApi } from "../services/reviewApi";
import ReviewEditor from "../components/ReviewEditor";
import AccountCenterShell from "../components/AccountCenterShell";
import { AlertCircleIcon, CreditCardIcon, PackageIcon, RefreshIcon, TruckIcon, UserIcon } from "../components/CustomerIcon";
import {
  getStatusConfig,
  getPaymentStatusConfig,
  getShippingStatusConfig,
  canCustomerCancelOrder,
} from "../services/orderStatusConfig";

// ── Helpers ──────────────────────────────────────────────────────────────────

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
  if (amount == null) return "—";
  return `${Number(amount).toLocaleString("vi-VN")}đ`;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const cfg = getStatusConfig(status);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${cfg.colorClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

function PaymentBadge({ status }) {
  const cfg = getPaymentStatusConfig(status);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${cfg.colorClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

function ShippingBadge({ status }) {
  const cfg = getShippingStatusConfig(status);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${cfg.colorClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

function OrderItemRow({ item, orderStatus, reviewEligibility, onOpenReview }) {
  const canReview = orderStatus === "COMPLETED"
    && reviewEligibility
    && (reviewEligibility.eligible || reviewEligibility.review);
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-[#DED9D0]/50 last:border-0">
      <div className="w-12 h-12 rounded-xl bg-[#E9E4DB] flex-shrink-0 overflow-hidden shadow-inner">
        <img
          src={item.productImage}
          alt={item.productName}
          className="w-full h-full object-cover"
          onError={(e) => { e.target.src = "https://placehold.co/80x80?text=MIN"; }}
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-serif text-[#332E29] text-sm truncate">{item.productName}</p>
        <p className="text-xs text-[#A39B8F] font-mono mt-0.5">
          {item.quantity} × {formatMoney(item.price)}
        </p>
        {item.note && (
          <p className="text-[11px] text-[#B8AEA4] italic mt-0.5">Ghi chú: {item.note}</p>
        )}
      </div>
      <div className="flex flex-col items-end gap-2 flex-shrink-0">
        <span className="font-mono font-bold text-[#332E29] text-sm">
          {formatMoney(item.subtotal)}
        </span>
        {canReview && (
          <button
            type="button"
            onClick={() => onOpenReview(item, reviewEligibility.review)}
            className="px-3 py-1.5 rounded-xl text-[11px] font-semibold text-[#849CA9] bg-white/70 border border-[#DED9D0] hover:bg-white transition-colors"
          >
            {reviewEligibility.review ? "Sửa đánh giá" : "Đánh giá"}
          </button>
        )}
      </div>
    </div>
  );
}

function OrderCard({
  order,
  isExpanded,
  isRefreshing,
  refreshError,
  isCancelling,
  isConfirmingCancel,
  cancelError,
  cancelSuccess,
  onToggle,
  onRefresh,
  onPromptCancel,
  onDismissCancel,
  onConfirmCancel,
  reviewEligibility,
  onOpenReview,
}) {
  const cfg = getStatusConfig(order.status);
  const isVietQR = order.paymentMethod === "VIETQR";
  const hasQR = isVietQR
    && order.status === "PENDING"
    && order.paymentStatus === "UNCONFIRMED"
    && order.qrCodeData;
  const canCancel = canCustomerCancelOrder(order);

  return (
    <div
      className={`rounded-3xl border transition-all duration-200 ${
        isExpanded
          ? "border-[#849CA9]/40 bg-[#F3EFEB] shadow-[6px_6px_18px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.85)]"
          : "border-white/60 bg-[#F3EFEB] shadow-[4px_4px_12px_rgba(135,125,110,0.10),_-3px_-3px_10px_rgba(255,255,255,0.80)] hover:shadow-[6px_6px_18px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.85)]"
      }`}
    >
      {/* ── Card Header (always visible) ── */}
      <button
        type="button"
        onClick={() => onToggle(order.id)}
        className="w-full text-left p-5 sm:p-6"
        aria-expanded={isExpanded}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          {/* Left: order ID + date */}
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-serif text-[#332E29] font-bold text-base">
                Đơn #{order.id}
              </span>
              <StatusBadge status={order.status} />
              <PaymentBadge status={order.paymentStatus} />
            </div>
            <span className="text-xs text-[#A39B8F]">{formatDate(order.createdAt)}</span>
          </div>

          {/* Right: total + chevron */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="font-mono font-bold text-[#849CA9] text-base">
              {formatMoney(order.totalAmount)}
            </span>
            <span
              className={`text-[#A39B8F] transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            >
              ▾
            </span>
          </div>
        </div>

        {/* Summary row: recipient + payment + shipping type */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs text-[#7A7369]">
          <div className="flex items-center gap-1.5">
            <UserIcon size={15} className="text-[#849CA9] flex-shrink-0" />
            <span>{order.customerName} — {order.customerPhone}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CreditCardIcon size={15} className="text-[#849CA9] flex-shrink-0" />
            <span>{isVietQR ? "Chuyển khoản VietQR" : "COD"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <TruckIcon size={15} className="text-[#849CA9] flex-shrink-0" />
            <span>{order.isExpressShipping ? "Hỏa tốc" : "Tiêu chuẩn"}</span>
          </div>
        </div>
      </button>

      {/* ── Expanded Detail ── */}
      {isExpanded && (
        <div className="px-5 sm:px-6 pb-6 space-y-5 border-t border-[#DED9D0]/60">

          {/* Refresh & Cancel Actions */}
          <div className="pt-4 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-[#A39B8F] italic">
                Thực hiện đơn: <strong className={`not-italic ${cfg.colorClass.split(" ")[1]}`}>{cfg.label}</strong>
              </span>
              <PaymentBadge status={order.paymentStatus} />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onRefresh(order.id)}
                disabled={isRefreshing || isCancelling}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold
                  bg-[#EBE7E0] text-[#849CA9] border border-[#DED9D0]
                  hover:bg-[#E2DACF] disabled:opacity-50 disabled:cursor-not-allowed transition-all
                  shadow-[2px_2px_5px_rgba(135,125,110,0.10),_-2px_-2px_5px_rgba(255,255,255,0.80)]"
              >
                {isRefreshing ? (
                  <><span className="h-3 w-3 rounded-full border-2 border-[#849CA9]/30 border-t-[#849CA9] animate-spin" aria-hidden="true" /> Đang cập nhật...</>
                ) : (
                  <><RefreshIcon size={14} /> Cập nhật trạng thái</>
                )}
              </button>

              {canCancel && !isConfirmingCancel && (
                <button
                  type="button"
                  onClick={() => onPromptCancel(order.id)}
                  disabled={isCancelling}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold
                    bg-[#F2DADA]/40 text-[#8B3A3A] border border-[#D48A7A]/30
                    hover:bg-[#F2DADA] disabled:opacity-50 disabled:cursor-not-allowed transition-all
                    shadow-[2px_2px_5px_rgba(212,138,122,0.15),_-2px_-2px_5px_rgba(255,255,255,0.80)]"
                >
                  <span>✕</span> Hủy đơn
                </button>
              )}
            </div>
          </div>

          {/* Inline cancel confirmation */}
          {canCancel && isConfirmingCancel && (
            <div className="p-3.5 rounded-2xl bg-[#F2DADA]/30 border border-[#D48A7A]/30 space-y-2 text-xs">
              <p className="font-semibold text-[#8B3A3A]">Bạn có chắc muốn hủy đơn hàng này?</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={onDismissCancel}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#EBE7E0] text-[#7A7369] border border-[#DED9D0] hover:bg-[#E2DACF] disabled:opacity-50 transition-all"
                >
                  Không
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => onConfirmCancel(order.id)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#D48A7A] text-white hover:bg-[#C27969] disabled:opacity-50 transition-all shadow-[2px_2px_5px_rgba(212,138,122,0.3)]"
                >
                  {isCancelling ? (
                    <><span className="inline-block h-3 w-3 rounded-full border-2 border-[#D48A7A]/30 border-t-[#D48A7A] animate-spin mr-1" aria-hidden="true" /> Đang hủy...</>
                  ) : (
                    "Xác nhận hủy"
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Feedback messages */}
          {cancelSuccess && (
            <p className="text-xs text-[#3A6B3A] bg-[#D9ECD9]/40 px-3 py-2 rounded-xl border border-[#5A9E5A]/20">
              ✓ {cancelSuccess.message}
            </p>
          )}

          {cancelError && (
            <p className="text-xs text-[#D48A7A] bg-[#D48A7A]/10 px-3 py-2 rounded-xl">
              {cancelError.message}
            </p>
          )}

          {refreshError && (
            <p className="text-xs text-[#D48A7A] bg-[#D48A7A]/10 px-3 py-2 rounded-xl">
              {refreshError.message}
            </p>
          )}

          {/* Shipping address */}
          <div className="p-4 rounded-2xl bg-[#ECE8E1] space-y-1 text-xs
            shadow-[inset_2px_2px_5px_rgba(125,115,100,0.15),_inset_-1px_-1px_4px_rgba(255,255,255,0.80)]">
            <p className="text-[#A39B8F] uppercase tracking-wider font-bold text-[10px]">Địa chỉ nhận hàng</p>
            <p className="text-[#332E29]">{order.shippingAddress}</p>
          </div>

          <div className="p-4 rounded-2xl bg-[#ECE8E1] space-y-2 text-xs
            shadow-[inset_2px_2px_5px_rgba(125,115,100,0.15),_inset_-1px_-1px_4px_rgba(255,255,255,0.80)]">
            <p className="text-[#A39B8F] uppercase tracking-wider font-bold text-[10px]">Theo dõi giao hàng</p>
            {order.trackingCode ? (
              <>
                <p className="text-[#332E29]">Giao Hàng Tiết Kiệm</p>
                <p className="text-[#332E29]">Mã vận đơn: <strong className="font-mono">{order.trackingCode}</strong></p>
                <ShippingBadge status={order.shippingStatus} />
                {order.shippingStatusDescription && <p className="text-[#7A7369]">{order.shippingStatusDescription}</p>}
                <p className="text-[#A39B8F]">Cập nhật gần nhất: {formatDate(order.shippingLastSyncedAt)}</p>
              </>
            ) : (
              <p className="text-[#A39B8F] italic">Đơn hàng chưa được bàn giao cho đơn vị vận chuyển.</p>
            )}
          </div>

          {/* Order items */}
          <div className="space-y-0">
            <p className="text-[10px] uppercase tracking-wider text-[#A39B8F] font-bold mb-2">
              Sản phẩm ({(order.items || []).length})
            </p>
            <div className="p-3 rounded-2xl bg-[#ECE8E1]
              shadow-[inset_2px_2px_5px_rgba(125,115,100,0.15),_inset_-1px_-1px_4px_rgba(255,255,255,0.80)]">
              {(order.items || []).length === 0 ? (
                <p className="text-xs text-[#A39B8F] italic py-2 text-center">Không có sản phẩm</p>
              ) : (
                (order.items || []).map((item) => (
                  <OrderItemRow
                    key={item.productId}
                    item={item}
                    orderStatus={order.status}
                    reviewEligibility={reviewEligibility[item.productId]}
                    onOpenReview={onOpenReview}
                  />
                ))
              )}
            </div>
          </div>

          {/* Fee breakdown */}
          <div className="space-y-2 text-xs text-[#7A7369]">
            <div className="flex justify-between">
              <span>Phí vận chuyển ({order.isExpressShipping ? "Hỏa tốc" : "Tiêu chuẩn"}):</span>
              <span className="font-mono">{formatMoney(order.shippingFee)}</span>
            </div>
            <div className="flex justify-between items-end border-t border-[#DED9D0] pt-2">
              <span className="font-bold text-sm text-[#332E29]">Tổng thanh toán:</span>
              <span className="font-mono font-bold text-[#849CA9] text-base">{formatMoney(order.totalAmount)}</span>
            </div>
          </div>

          {/* VietQR section */}
          {isVietQR && order.status === "PENDING" && order.paymentStatus === "UNCONFIRMED" && (
            <div className="p-5 rounded-2xl bg-[#EBE7E0] text-center space-y-3
              shadow-[inset_3px_3px_8px_rgba(125,115,100,0.2),_inset_-2px_-2px_6px_rgba(255,255,255,0.7)]">
              <p className="text-[10px] uppercase tracking-wider text-[#A39B8F] font-bold">
                Thanh toán VietQR
              </p>
              {hasQR ? (
                <>
                  <div className="inline-block p-3 bg-white rounded-2xl shadow-inner mx-auto">
                    <img
                      src={order.qrCodeData}
                      alt={`VietQR đơn hàng #${order.id}`}
                      className="w-48 h-48 sm:w-56 sm:h-56 object-contain mx-auto"
                    />
                  </div>
                  <p className="text-xs text-[#7A7369]">
                    Số tiền: <strong className="font-mono text-[#332E29]">{formatMoney(order.totalAmount)}</strong>
                  </p>
                  <p className="text-[10px] text-[#A39B8F] italic">
                    Thanh toán đang chờ cửa hàng xác nhận.
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#A39B8F] italic">Không có dữ liệu mã QR cho đơn này.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function MyOrders() {
  const navigate = useNavigate();
  const sessionRef = useRef(null);

  const [state, setState] = useState({
    orders: [],
    loading: true,
    error: null,
    expandedId: null,
    refreshingId: null,
    refreshError: null,
    cancelConfirmId: null,
    cancellingId: null,
    cancelError: null,
    cancelSuccess: null,
  });
  const [reviewEligibility, setReviewEligibility] = useState({});
  const [reviewEditor, setReviewEditor] = useState(null);

  // Initialize session once
  useEffect(() => {
    const session = createMyOrdersSession({
      orderService: orderApi,
      normalizeError: apiError,
    });
    sessionRef.current = session;

    const unsub = session.subscribe(() => setState(session.getSnapshot()));
    session.loadOrders();

    return unsub;
  }, []);

  useEffect(() => {
    const productIds = [...new Set(
      state.orders
        .filter((order) => order.status === "COMPLETED")
        .flatMap((order) => (order.items || []).map((item) => item.productId))
        .filter(Boolean)
    )];
    if (productIds.length === 0) return undefined;

    let active = true;
    Promise.all(productIds.map(async (productId) => {
      try {
        return [productId, await reviewApi.getEligibility(productId)];
      } catch {
        return [productId, null];
      }
    })).then((entries) => {
      if (!active) return;
      setReviewEligibility((current) => ({ ...current, ...Object.fromEntries(entries) }));
    });
    return () => { active = false; };
  }, [state.orders]);

  const handleToggle = useCallback((id) => {
    sessionRef.current?.toggleExpand(id);
  }, []);

  const handleRefresh = useCallback((id) => {
    sessionRef.current?.refreshOrderStatus(id);
  }, []);

  const handlePromptCancel = useCallback((id) => {
    sessionRef.current?.promptCancelOrder(id);
  }, []);

  const handleDismissCancel = useCallback(() => {
    sessionRef.current?.dismissCancelPrompt();
  }, []);

  const handleConfirmCancel = useCallback((id) => {
    sessionRef.current?.cancelOrder(id);
  }, []);

  const handleRetry = useCallback(() => {
    sessionRef.current?.loadOrders();
  }, []);

  const handleOpenReview = useCallback((item, existingReview) => {
    setReviewEditor({ item, existingReview });
  }, []);

  const handleReviewSaved = useCallback((saved) => {
    setReviewEligibility((current) => ({
      ...current,
      [saved.productId]: { eligible: true, review: saved },
    }));
    setReviewEditor(null);
  }, []);

  const {
    orders,
    loading,
    error,
    expandedId,
    refreshingId,
    refreshError,
    cancelConfirmId,
    cancellingId,
    cancelError,
    cancelSuccess,
  } = state;

  // ── Loading state ──
  if (loading) {
    return (
      <AccountCenterShell>
      <div className="w-full flex flex-col">
        <div className="flex-1 min-h-[50vh] rounded-[3rem] p-[14px] sm:p-[22px]
          bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
          shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85)] flex">
          <div className="w-full h-full bg-[#ECE8E1] rounded-[2.5rem] flex flex-col items-center justify-center gap-4
            shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">
            <span className="h-8 w-8 rounded-full border-[3px] border-[#849CA9]/30 border-t-[#849CA9] animate-spin" aria-hidden="true" />
            <p className="text-sm text-[#A39B8F] italic">Đang tải đơn hàng...</p>
          </div>
        </div>
      </div>
      </AccountCenterShell>
    );
  }

  return (
    <AccountCenterShell>
    <div className="w-full flex flex-col">
      <div className="flex-1 rounded-[3rem] sm:rounded-[4rem] relative p-[14px] sm:p-[22px]
        bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
        shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex flex-col">
        <div className="w-full flex-1 bg-[#ECE8E1] rounded-[2.5rem] sm:rounded-[3rem] relative flex flex-col p-6 sm:p-10 gap-6
          shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">

          {/* ── Page Header ── */}
          <div className="border-b border-[#DED9D0]/80 pb-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-serif text-[#332E29] tracking-wide">
                Đơn hàng của tôi
              </h1>
              {!error && (
                <p className="text-sm text-[#7A7369] mt-1">
                  {orders.length === 0
                    ? "Bạn chưa có đơn hàng nào."
                    : `${orders.length} đơn hàng — mới nhất trước`}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="px-4 py-2 rounded-2xl text-xs font-semibold text-[#849CA9] bg-[#F3EFEB]
                border border-[#DED9D0] hover:bg-[#EBE7E0] transition-all
                shadow-[3px_3px_8px_rgba(135,125,110,0.10),_-2px_-2px_6px_rgba(255,255,255,0.80)]"
            >
              Tiếp tục mua sắm →
            </button>
          </div>

          {/* ── Error state ── */}
          {error && (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <AlertCircleIcon size={36} className="text-[#849CA9]" />
              <p className="text-sm text-[#D48A7A]">{error}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="px-6 py-2.5 rounded-2xl bg-[#849CA9] text-white text-sm font-bold
                  shadow-[4px_6px_15px_rgba(132,156,169,0.4)] hover:bg-[#708A96] transition-all"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* ── Empty state ── */}
          {!error && orders.length === 0 && (
            <div className="flex flex-col items-center gap-5 py-16 text-center">
              <div className="w-20 h-24 rounded-t-[3rem] rounded-b-[1rem] bg-[#E2DACF]
                shadow-[inset_5px_5px_12px_rgba(125,115,100,0.3),_inset_-2px_-2px_6px_rgba(255,255,255,0.8)]
                flex items-center justify-center text-3xl">
                <PackageIcon size={32} className="text-[#849CA9]" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-serif text-[#332E29]">Chưa có đơn hàng nào</h2>
                <p className="text-sm text-[#A39B8F] italic">
                  Hãy khám phá các sản phẩm thêu tay của Min Embroidery.
                </p>
              </div>
              <button
                onClick={() => navigate("/products")}
                className="px-8 py-3 rounded-2xl text-sm font-bold text-white bg-[#849CA9]
                  shadow-[4px_6px_15px_rgba(132,156,169,0.4)] hover:bg-[#708A96] transition-all uppercase tracking-wider"
              >
                Xem sản phẩm
              </button>
            </div>
          )}

          {/* ── Orders list ── */}
          {!error && orders.length > 0 && (
            <div className="space-y-4">
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  isExpanded={expandedId === Number(order.id)}
                  isRefreshing={refreshingId === Number(order.id)}
                  refreshError={
                    refreshError && refreshError.id === Number(order.id) ? refreshError : null
                  }
                  isCancelling={cancellingId === Number(order.id)}
                  isConfirmingCancel={cancelConfirmId === Number(order.id)}
                  cancelError={
                    cancelError && cancelError.id === Number(order.id) ? cancelError : null
                  }
                  cancelSuccess={
                    cancelSuccess && cancelSuccess.id === Number(order.id) ? cancelSuccess : null
                  }
                  onToggle={handleToggle}
                  onRefresh={handleRefresh}
                  onPromptCancel={handlePromptCancel}
                  onDismissCancel={handleDismissCancel}
                  onConfirmCancel={handleConfirmCancel}
                  reviewEligibility={reviewEligibility}
                  onOpenReview={handleOpenReview}
                />
              ))}
            </div>
          )}

        </div>
      </div>
      {reviewEditor && (
        <div className="fixed inset-0 z-50 bg-black/35 p-4 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Đánh giá sản phẩm">
          <div className="w-full max-w-lg rounded-3xl bg-[#F3EFEB] border border-white p-6 shadow-2xl">
            <ReviewEditor
              productId={reviewEditor.item.productId}
              productName={reviewEditor.item.productName}
              existingReview={reviewEditor.existingReview}
              onSaved={handleReviewSaved}
              onClose={() => setReviewEditor(null)}
            />
          </div>
        </div>
      )}
    </div>
    </AccountCenterShell>
  );
}
