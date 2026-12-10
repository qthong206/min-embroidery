import { useState, useEffect, useRef } from "react";
import { adminOrderApi } from "../services/adminOrderApi";
import { apiError } from "../services/apiError";
import { createAdminOrdersSession } from "../services/createAdminOrdersSession";
import {
  getStatusConfig,
  getPaymentStatusConfig,
  getShippingStatusConfig,
  getAllowedAdminTransitions,
  ADMIN_STATUS_FILTER_OPTIONS,
} from "../services/orderStatusConfig";
import { ClipboardIcon, PackageIcon, SearchIcon } from "../components/CustomerIcon";
import AdminModal, { AdminModalCloseButton } from "../components/AdminModal";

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

function OrderDetailModal({
  order,
  loading,
  error,
  isUpdating,
  updateError,
  updateSuccess,
  isConfirmingPayment,
  paymentError,
  paymentSuccess,
  isCreatingShipment,
  isRefreshingShipment,
  shipmentError,
  shipmentSuccess,
  onClose,
  onUpdateStatus,
  onConfirmPayment,
  onCreateShipment,
  onRefreshShipment,
}) {
  const [selectedNextStatus, setSelectedNextStatus] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [showShipmentConfirm, setShowShipmentConfirm] = useState(false);

  if (!order && !loading && !error) return null;

  const allowedTransitions = order ? getAllowedAdminTransitions(order) : [];
  const cfg = order ? getStatusConfig(order.status) : null;
  const isVietQR = order?.paymentMethod === "VIETQR";
  const showQr = isVietQR
    && order?.status === "PENDING"
    && order?.paymentStatus === "UNCONFIRMED"
    && order?.qrCodeData;
  const nextCfg = selectedNextStatus ? getStatusConfig(selectedNextStatus) : null;

  const handleConfirmSubmit = () => {
    if (!selectedNextStatus || !order) return;
    onUpdateStatus(order.id, selectedNextStatus);
    setShowConfirm(false);
  };

  const handlePaymentConfirmSubmit = () => {
    if (!order) return;
    onConfirmPayment(order.id);
    setShowPaymentConfirm(false);
  };

  const handleShipmentConfirmSubmit = () => {
    if (!order) return;
    onCreateShipment(order.id);
    setShowShipmentConfirm(false);
  };

  return (
    <AdminModal
      onClose={onClose}
      closeOnBackdrop={!isUpdating && !isConfirmingPayment && !isCreatingShipment && !isRefreshingShipment}
      ariaLabelledby="order-detail-title"
      panelClassName="admin-order-dialog admin-workspace-dialog"
    >
        
        {/* Header */}
        <div className="admin-workspace-header border-b border-[#DED9D0]/70 flex items-center justify-between gap-3 bg-[#EBE7E0]">
          <div className="admin-order-heading">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="order-detail-title" className="text-xl font-serif font-bold text-[#332E29]">
                Chi tiết đơn hàng #{order?.id || "..."}
              </h2>
              {cfg && <StatusBadge status={order.status} />}
            </div>
            {order && <p className="text-xs text-[#A39B8F] mt-1">Ngày đặt: {formatDate(order.createdAt)}</p>}
          </div>
          <AdminModalCloseButton onClick={onClose} disabled={isUpdating || isConfirmingPayment || isCreatingShipment || isRefreshingShipment} />
        </div>

        {/* Content Body */}
        <div className="admin-workspace-body">
          {loading && (
            <div className="py-12 text-center text-[#7A7369]">
              <span className="inline-block w-6 h-6 border-3 border-[#849CA9] border-t-transparent rounded-full animate-spin mr-2 align-middle" />
              Đang tải chi tiết đơn hàng...
            </div>
          )}

          {error && (
            <div className="p-4 rounded-2xl bg-[#D48A7A]/10 text-[#D48A7A] text-xs">
              {error}
            </div>
          )}

          {!loading && order && (
            <>
              {/* Feedback messages */}
              {updateSuccess && (
                <div className="p-3.5 rounded-2xl bg-[#D9ECD9]/50 text-[#3A6B3A] text-xs font-semibold border border-[#5A9E5A]/30">
                  ✓ {updateSuccess.message}
                </div>
              )}

              {updateError && (
                <div className="p-3.5 rounded-2xl bg-[#D48A7A]/10 text-[#D48A7A] text-xs font-semibold border border-[#D48A7A]/30">
                  ✕ {updateError.message}
                </div>
              )}

              {paymentSuccess && (
                <div className="p-3.5 rounded-2xl bg-[#D9ECD9]/50 text-[#3A6B3A] text-xs font-semibold border border-[#5A9E5A]/30">
                  ✓ {paymentSuccess.message}
                </div>
              )}

              {paymentError && (
                <div className="p-3.5 rounded-2xl bg-[#D48A7A]/10 text-[#D48A7A] text-xs font-semibold border border-[#D48A7A]/30">
                  ✕ {paymentError.message}
                </div>
              )}

              {shipmentSuccess && (
                <div className="p-3.5 rounded-2xl bg-[#D9ECD9]/50 text-[#3A6B3A] text-xs font-semibold border border-[#5A9E5A]/30">
                  ✓ {shipmentSuccess.message}
                </div>
              )}

              {shipmentError && (
                <div className="p-3.5 rounded-2xl bg-[#D48A7A]/10 text-[#D48A7A] text-xs font-semibold border border-[#D48A7A]/30">
                  ✕ {shipmentError.message}
                </div>
              )}

              <div className="admin-order-columns">
                <div className="admin-workspace-column admin-order-information">
              {/* Customer & Delivery snapshot */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-2xl bg-[#ECE8E1] space-y-1 shadow-inner">
                  <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">Khách hàng</p>
                  <p className="font-semibold text-[#332E29]">{order.customerName}</p>
                  <p className="text-[#7A7369]">SĐT: {order.customerPhone}</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#ECE8E1] space-y-1 shadow-inner">
                  <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">Thanh toán & Vận chuyển</p>
                  <p className="text-[#332E29]">
                    Phương thức: <strong>{isVietQR ? "VietQR" : "COD"}</strong>
                  </p>
                  <PaymentBadge status={order.paymentStatus} />
                  <p className="text-[#7A7369]">
                    Giao hàng: <strong>{order.isExpressShipping ? "Hỏa tốc" : "Tiêu chuẩn"}</strong>
                  </p>
                </div>
              </div>

              {/* Shipping Address */}
              <div className="p-4 rounded-2xl bg-[#ECE8E1] text-xs shadow-inner space-y-1">
                <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">Địa chỉ nhận hàng</p>
                <p className="text-[#332E29]">{order.shippingAddress}</p>
              </div>

              {order.customerNote && (
                <div className="p-4 rounded-2xl bg-[#ECE8E1] text-xs shadow-inner space-y-1">
                  <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">Ghi chú đơn hàng</p>
                  <p className="whitespace-pre-wrap text-[#332E29]">{order.customerNote}</p>
                </div>
              )}

              {/* GHTK shipment is separate from fulfillment status. */}
              <div className="p-4 rounded-2xl bg-[#EBE7E0] border border-[#DED9D0] space-y-3 text-xs">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="space-y-1.5">
                    <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">Giao hàng GHTK</p>
                    {order.trackingCode ? (
                      <>
                        <p className="text-[#332E29]">Nhà vận chuyển: <strong>{order.shippingProvider || "GHTK"}</strong></p>
                        <p className="text-[#332E29]">Mã vận đơn: <strong className="font-mono">{order.trackingCode}</strong></p>
                        <ShippingBadge status={order.shippingStatus} />
                        {order.shippingStatusDescription && (
                          <p className="text-[#7A7369]">{order.shippingStatusDescription}</p>
                        )}
                        <p className="text-[#A39B8F]">Lần cập nhật gần nhất: {formatDate(order.shippingLastSyncedAt)}</p>
                      </>
                    ) : (
                      <p className="text-[#A39B8F] italic">Chưa có vận đơn.</p>
                    )}
                  </div>
                  {order.trackingCode ? (
                    <button
                      type="button"
                      disabled={isRefreshingShipment || isCreatingShipment}
                      onClick={() => onRefreshShipment(order.id)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#849CA9] text-white hover:bg-[#708A96] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      {isRefreshingShipment ? "Đang làm mới..." : "Làm mới trạng thái vận chuyển"}
                    </button>
                  ) : order.status === "PROCESSING" ? (
                    <button
                      type="button"
                      disabled={isCreatingShipment || isRefreshingShipment}
                      onClick={() => setShowShipmentConfirm(true)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#849CA9] text-white hover:bg-[#708A96] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      {isCreatingShipment ? "Đang tạo..." : "Tạo vận đơn GHTK"}
                    </button>
                  ) : null}
                </div>

                {showShipmentConfirm && !order.trackingCode && order.status === "PROCESSING" && (
                  <div className="p-3.5 rounded-xl bg-[#F0E9D2]/60 border border-[#C5A55A]/40 space-y-2">
                    <p className="font-semibold text-[#8B7355]">Tạo vận đơn GHTK cho đơn hàng #{order.id}?</p>
                    <p className="text-[#7A7369]">Thông tin người nhận, sản phẩm và tiền thu hộ sẽ được lấy từ đơn hàng.</p>
                    <div className="flex items-center gap-2">
                      <button type="button" disabled={isCreatingShipment} onClick={() => setShowShipmentConfirm(false)} className="px-3 py-1.5 rounded-lg font-semibold bg-white text-[#7A7369] border border-[#DED9D0]">Hủy bỏ</button>
                      <button type="button" disabled={isCreatingShipment} onClick={handleShipmentConfirmSubmit} className="px-3 py-1.5 rounded-lg font-semibold bg-[#849CA9] text-white disabled:opacity-40">
                        {isCreatingShipment ? "Đang xử lý..." : "Xác nhận tạo"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Items */}
              <div className="admin-order-items space-y-2">
                <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">
                  Sản phẩm ({(order.items || []).length})
                </p>
                <div className="admin-order-item-list p-3 rounded-2xl bg-[#ECE8E1] shadow-inner divide-y divide-[#DED9D0]/60">
                  {(order.items || []).map((item) => (
                    <div key={item.productId} className="py-2.5 flex items-center justify-between gap-3 first:pt-1 last:pb-1">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.productImage}
                          alt={item.productName}
                          className="w-10 h-10 object-cover rounded-xl bg-white shadow-sm flex-shrink-0"
                          onError={(e) => { e.target.src = "https://placehold.co/80x80?text=MIN"; }}
                        />
                        <div className="min-w-0">
                          <p className="font-serif text-sm font-semibold text-[#332E29] line-clamp-2">{item.productName}</p>
                          <p className="text-[11px] text-[#A39B8F] font-mono">
                            {item.quantity} × {formatMoney(item.price)}
                          </p>
                          {item.note && <p className="text-[10px] text-[#B8AEA4] italic">Ghi chú: {item.note}</p>}
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#332E29]">
                        {formatMoney(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

                </div>
                <div className="admin-workspace-column admin-order-actions">
              {/* Summary breakdown */}
              <div className="p-4 rounded-2xl bg-[#ECE8E1] text-xs space-y-1.5 shadow-inner">
                <div className="flex justify-between text-[#7A7369]">
                  <span>Phí vận chuyển:</span>
                  <span className="font-mono">{formatMoney(order.shippingFee)}</span>
                </div>
                <div className="flex justify-between items-end border-t border-[#DED9D0] pt-2">
                  <span className="font-bold text-sm text-[#332E29]">Tổng thanh toán:</span>
                  <span className="font-mono font-bold text-base text-[#849CA9]">{formatMoney(order.totalAmount)}</span>
                </div>
              </div>

              {/* Payment confirmation is independent from fulfillment. */}
              <div className="p-4 rounded-2xl bg-[#EBE7E0] border border-[#DED9D0] space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">
                      Trạng thái thanh toán
                    </p>
                    <div className="mt-2"><PaymentBadge status={order.paymentStatus} /></div>
                  </div>
                  {order.paymentStatus !== "PAID" && (
                    <button
                      type="button"
                      disabled={isConfirmingPayment}
                      onClick={() => setShowPaymentConfirm(true)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#5A9E5A] text-white hover:bg-[#4B8A4B] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      {isConfirmingPayment ? "Đang xác nhận..." : "Xác nhận đã thanh toán"}
                    </button>
                  )}
                </div>

                {showPaymentConfirm && order.paymentStatus !== "PAID" && (
                  <div className="p-3.5 rounded-xl bg-[#F0E9D2]/60 border border-[#C5A55A]/40 text-xs space-y-2">
                    <p className="font-semibold text-[#8B7355]">
                      Xác nhận đơn hàng #{order.id} đã thanh toán? Thao tác này không thể hạ trạng thái về chưa xác nhận.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isConfirmingPayment}
                        onClick={() => setShowPaymentConfirm(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-[#7A7369] border border-[#DED9D0] hover:bg-[#EBE7E0]"
                      >
                        Hủy bỏ
                      </button>
                      <button
                        type="button"
                        disabled={isConfirmingPayment}
                        onClick={handlePaymentConfirmSubmit}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#5A9E5A] text-white hover:bg-[#4B8A4B] shadow-sm"
                      >
                        {isConfirmingPayment ? "Đang xử lý..." : "Xác nhận thanh toán"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Status transition section */}
              <div className="p-4 rounded-2xl bg-[#EBE7E0] border border-[#DED9D0] space-y-3">
                <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">
                  Chuyển trạng thái đơn hàng
                </p>

                {allowedTransitions.length === 0 ? (
                  <p className="text-xs text-[#A39B8F] italic">
                    Đơn hàng đã ở trạng thái kết thúc ({cfg?.label}). Không thể chuyển đổi tiếp.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <select
                        value={selectedNextStatus}
                        onChange={(e) => { setSelectedNextStatus(e.target.value); setShowConfirm(false); }}
                        disabled={isUpdating}
                        className="px-3 py-2 rounded-xl text-xs bg-white border border-[#DED9D0] text-[#332E29] focus:outline-none focus:ring-1 focus:ring-[#849CA9]"
                      >
                        <option value="">-- Chọn trạng thái tiếp theo --</option>
                        {allowedTransitions.map((st) => (
                          <option key={st} value={st}>
                            {getStatusConfig(st).label} ({st})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={!selectedNextStatus || isUpdating}
                        onClick={() => setShowConfirm(true)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#849CA9] text-white hover:bg-[#708A96] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                      >
                        {isUpdating ? "Đang cập nhật..." : "Cập nhật trạng thái"}
                      </button>
                    </div>

                    {showConfirm && nextCfg && (
                      <div className="p-3.5 rounded-xl bg-[#F0E9D2]/60 border border-[#C5A55A]/40 text-xs space-y-2">
                        <p className="font-semibold text-[#8B7355]">
                          Xác nhận: Bạn có chắc chắn muốn chuyển đơn hàng #{order.id} sang &quot;{nextCfg.label}&quot;?
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => setShowConfirm(false)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-[#7A7369] border border-[#DED9D0] hover:bg-[#EBE7E0]"
                          >
                            Hủy bỏ
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={handleConfirmSubmit}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#849CA9] text-white hover:bg-[#708A96] shadow-sm"
                          >
                            {isUpdating ? "Đang xử lý..." : "Xác nhận chuyển"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>              {/* VietQR View if applicable */}
              {showQr && (
                <div className="p-4 rounded-2xl bg-[#ECE8E1] text-center space-y-2 shadow-inner">
                  <p className="text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider">Mã thanh toán VietQR</p>
                  <div className="inline-block p-2 bg-white rounded-xl shadow-sm">
                    <img src={order.qrCodeData} alt="VietQR" className="w-36 h-36 object-contain" />
                  </div>
                  <p className="text-[10px] text-[#A39B8F] italic">
                    QR chỉ hiển thị khi đơn VietQR đang chờ và chưa xác nhận thanh toán.
                  </p>
                </div>
              )}

                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="admin-workspace-footer border-t border-[#DED9D0]/70 bg-[#EBE7E0] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-white text-[#7A7369] border border-[#DED9D0] hover:bg-[#ECE8E1] transition-all"
          >
            Đóng
          </button>
        </div>

    </AdminModal>
  );
}

export default function AdminOrders() {
  const sessionRef = useRef(null);

  const [state, setState] = useState({
    orders: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
    statusFilter: "",
    query: "",
    loading: true,
    error: null,
    selectedOrder: null,
    detailLoading: false,
    detailError: null,
    updatingOrderId: null,
    updateError: null,
    updateSuccess: null,
    confirmingPaymentId: null,
    paymentError: null,
    paymentSuccess: null,
    creatingShipmentId: null,
    refreshingShipmentId: null,
    shipmentError: null,
    shipmentSuccess: null,
    listSyncWarning: null,
  });

  const [searchInput, setSearchInput] = useState("");
  const debounceTimerRef = useRef(null);

  useEffect(() => {
    const session = createAdminOrdersSession({
      adminOrderService: adminOrderApi,
      normalizeError: apiError,
    });
    sessionRef.current = session;

    const unsub = session.subscribe(() => setState(session.getSnapshot()));
    session.loadOrders();

    return () => {
      unsub();
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchInput(val);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      sessionRef.current?.setQuery(val);
    }, 400);
  };

  const handleStatusFilterChange = (e) => {
    const val = e.target.value;
    sessionRef.current?.setStatusFilter(val);
  };

  const handlePrevPage = () => {
    sessionRef.current?.prevPage();
  };

  const handleNextPage = () => {
    sessionRef.current?.nextPage();
  };

  const handleSelectOrder = (id) => {
    sessionRef.current?.selectOrder(id);
  };

  const handleCloseDetail = () => {
    sessionRef.current?.closeDetail();
  };

  const handleUpdateStatus = (id, newStatus) => {
    sessionRef.current?.updateOrderStatus(id, newStatus);
  };

  const handleConfirmPayment = (id) => {
    sessionRef.current?.confirmPayment(id);
  };

  const handleCreateShipment = (id) => {
    sessionRef.current?.createShipment(id);
  };

  const handleRefreshShipment = (id) => {
    sessionRef.current?.refreshShipment(id);
  };

  const handleRetry = () => {
    sessionRef.current?.loadOrders();
  };

  const {
    orders,
    page,
    totalElements,
    totalPages,
    first,
    last,
    statusFilter,
    loading,
    error,
    selectedOrder,
    detailLoading,
    detailError,
    updatingOrderId,
    updateError,
    updateSuccess,
    confirmingPaymentId,
    paymentError,
    paymentSuccess,
    creatingShipmentId,
    refreshingShipmentId,
    shipmentError,
    shipmentSuccess,
    listSyncWarning,
  } = state;

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      {/* Page Title & Stats */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-b border-[#DED9D0]/80 pb-4">
        <div>
          <div className="flex items-center gap-3">
            <ClipboardIcon size={24} className="text-[#849CA9]" />
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#332E29]">
              Quản lý đơn hàng
            </h1>
          </div>
          <p className="text-sm text-[#7A7369] mt-1">
            Tìm kiếm, lọc và cập nhật trạng thái đơn hàng
          </p>
        </div>
        <div className="px-3.5 py-1.5 rounded-2xl bg-[#F3EFEB] border border-white/60 shadow-sm text-xs font-semibold text-[#849CA9]">
          Tổng cộng: <span className="font-mono text-[#332E29] font-bold">{totalElements}</span> đơn
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Search Input */}
          <div className="sm:col-span-2 relative">
            <input
              type="text"
              value={searchInput}
              onChange={handleSearchChange}
              placeholder="Tìm theo Mã đơn, Tên khách hàng, SĐT, Email..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-[#DED9D0] text-sm text-[#332E29] placeholder-[#A39B8F] focus:outline-none focus:ring-1 focus:ring-[#849CA9] shadow-inner"
            />
            <SearchIcon size={17} className="absolute left-3 top-3 text-[#849CA9]" />
          </div>

          {/* Status Filter Dropdown */}
          <div>
            <select
              value={statusFilter}
              onChange={handleStatusFilterChange}
              className="w-full px-3 py-2.5 rounded-2xl bg-white border border-[#DED9D0] text-xs text-[#332E29] focus:outline-none focus:ring-1 focus:ring-[#849CA9] shadow-sm font-medium"
            >
              {ADMIN_STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} {opt.value ? `(${opt.value})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Filter Tabs / Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scroll">
          {ADMIN_STATUS_FILTER_OPTIONS.map((opt) => {
            const isActive = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => sessionRef.current?.setStatusFilter(opt.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? "bg-[#849CA9] text-white shadow-sm"
                    : "bg-white/80 text-[#7A7369] hover:bg-white hover:text-[#332E29] border border-[#DED9D0]/60"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {listSyncWarning && (
        <div className="p-3 rounded-2xl bg-[#F0E9D2]/60 border border-[#C5A55A]/40 text-xs text-[#8B7355]">
          {listSyncWarning}
        </div>
      )}

          {/* Loading State */}
          {loading && (
            <div className="py-20 text-center text-[#7A7369] space-y-2">
              <span className="inline-block w-8 h-8 border-4 border-[#849CA9] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs italic text-[#A39B8F]">Đang tải dữ liệu đơn hàng...</p>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="py-16 text-center space-y-3">
              <p className="text-sm text-[#D48A7A]">{error}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="px-5 py-2 rounded-2xl bg-[#849CA9] text-white text-xs font-bold hover:bg-[#708A96] transition-all shadow-md"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && orders.length === 0 && (
            <div className="py-16 text-center text-[#A39B8F] space-y-2">
              <PackageIcon size={32} className="mx-auto text-[#849CA9]" />
              <p className="text-sm">Không tìm thấy đơn hàng nào phù hợp.</p>
            </div>
          )}

          {/* Order List / Table */}
          {!loading && !error && orders.length > 0 && (
            <div className="space-y-3">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-[#DED9D0]/70 bg-white/70 shadow-sm">
                <table className="w-full min-w-[1020px] text-left text-xs text-[#332E29]">
                  <thead className="bg-[#EBE7E0] text-[#A39B8F] uppercase font-bold text-[10px] tracking-wider border-b border-[#DED9D0]/70">
                    <tr>
                      <th className="p-3.5">Mã đơn</th>
                      <th className="p-3.5">Ngày đặt</th>
                      <th className="p-3.5">Khách hàng</th>
                      <th className="p-3.5">SĐT</th>
                      <th className="p-3.5">Phương thức</th>
                      <th className="p-3.5">Thanh toán</th>
                      <th className="p-3.5">Vận chuyển</th>
                      <th className="p-3.5">Thực hiện đơn</th>
                      <th className="p-3.5 text-right">Tổng tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED9D0]/50">
                    {orders.map((order) => (
                      <tr
                        key={order.id}
                        tabIndex={0}
                        aria-label={`Xem chi tiết đơn hàng #${order.id}`}
                        onClick={(event) => {
                          if (!event.target.closest("button, a, input, select, textarea")) handleSelectOrder(order.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            handleSelectOrder(order.id);
                          }
                        }}
                        className="cursor-pointer hover:bg-[#F3EFEB] focus-visible:bg-[#F3EFEB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#849CA9] transition-colors"
                      >
                        <td className="p-3.5 font-bold font-serif text-[#332E29]">#{order.id}</td>
                        <td className="p-3.5 text-[#A39B8F]">{formatDate(order.createdAt)}</td>
                        <td className="p-3.5 font-medium">{order.customerName}</td>
                        <td className="p-3.5 font-mono text-[#7A7369]">{order.customerPhone}</td>
                        <td className="p-3.5">{order.paymentMethod === "VIETQR" ? "VietQR" : "COD"}</td>
                        <td className="p-3.5"><PaymentBadge status={order.paymentStatus} /></td>
                        <td className="p-3.5">{order.isExpressShipping ? "Hỏa tốc" : "Tiêu chuẩn"}</td>
                        <td className="p-3.5"><StatusBadge status={order.status} /></td>
                        <td className="p-3.5 text-right font-mono font-bold text-[#849CA9]">
                          {formatMoney(order.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    tabIndex={0}
                    aria-label={`Xem chi tiết đơn hàng #${order.id}`}
                    onClick={(event) => {
                      if (!event.target.closest("button, a, input, select, textarea")) handleSelectOrder(order.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleSelectOrder(order.id);
                      }
                    }}
                    className="cursor-pointer p-4 rounded-2xl bg-white/80 border border-[#DED9D0]/70 shadow-sm space-y-2.5 text-xs hover:border-[#849CA9]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-serif font-bold text-[#332E29]">#{order.id}</span>
                      <div className="flex flex-col items-end gap-1">
                        <StatusBadge status={order.status} />
                        <PaymentBadge status={order.paymentStatus} />
                      </div>
                    </div>
                    <div className="text-[11px] text-[#A39B8F] flex justify-between">
                      <span>{formatDate(order.createdAt)}</span>
                      <span>{order.paymentMethod} • {order.isExpressShipping ? "Hỏa tốc" : "Tiêu chuẩn"}</span>
                    </div>
                    <div className="flex justify-between items-baseline border-t border-[#DED9D0]/50 pt-2">
                      <div>
                        <p className="font-semibold text-[#332E29]">{order.customerName}</p>
                        <p className="text-[#7A7369] font-mono text-[11px]">{order.customerPhone}</p>
                      </div>
                      <span className="font-mono font-bold text-sm text-[#849CA9]">
                        {formatMoney(order.totalAmount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination Controls */}
              <div className="pt-4 border-t border-[#DED9D0]/70 flex items-center justify-between flex-wrap gap-3">
                <span className="text-xs text-[#A39B8F]">
                  Trang <strong className="text-[#332E29]">{totalPages > 0 ? page + 1 : 0}</strong> / {totalPages}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={first || loading}
                    onClick={handlePrevPage}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-[#DED9D0] text-[#7A7369] hover:bg-[#EBE7E0] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                  >
                    ← Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={last || loading}
                    onClick={handleNextPage}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-[#DED9D0] text-[#7A7369] hover:bg-[#EBE7E0] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                  >
                    Trang sau →
                  </button>
                </div>
              </div>
            </div>
          )}

      {/* Order Detail Modal */}
      {(selectedOrder || detailLoading || detailError) && (
        <OrderDetailModal
          key={selectedOrder ? `${selectedOrder.id}-${selectedOrder.status}` : (detailLoading ? 'loading' : 'modal')}
          order={selectedOrder}
          loading={detailLoading}
          error={detailError}
          isUpdating={updatingOrderId != null}
          updateError={updateError}
          updateSuccess={updateSuccess}
          isConfirmingPayment={confirmingPaymentId != null}
          paymentError={paymentError}
          paymentSuccess={paymentSuccess}
          isCreatingShipment={creatingShipmentId != null}
          isRefreshingShipment={refreshingShipmentId != null}
          shipmentError={shipmentError}
          shipmentSuccess={shipmentSuccess}
          onClose={handleCloseDetail}
          onUpdateStatus={handleUpdateStatus}
          onConfirmPayment={handleConfirmPayment}
          onCreateShipment={handleCreateShipment}
          onRefreshShipment={handleRefreshShipment}
        />
      )}
    </div>
  );
}
