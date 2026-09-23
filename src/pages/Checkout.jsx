import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { addressApi } from "../services/addressApi";
import { shippingApi } from "../services/shippingApi";
import { orderApi } from "../services/orderApi";
import { apiError } from "../services/apiError";
import { createCheckoutSession } from "../services/createCheckoutSession";
import { getPaymentStatusConfig } from "../services/orderStatusConfig";
import { CreditCardIcon, MapPinIcon, ShoppingCartIcon, TruckIcon } from "../components/CustomerIcon";

export default function Checkout() {
  const navigate = useNavigate();
  const { cart, refreshCart } = useCart();
  const items = cart?.items || [];

  const session = useMemo(
    () =>
      createCheckoutSession({
        addressService: addressApi,
        shippingService: shippingApi,
        orderService: orderApi,
        normalizeError: apiError,
      }),
    []
  );

  useEffect(() => {
    session.setRefreshCart(refreshCart);
  }, [session, refreshCart]);

  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);

  useEffect(() => {
    session.loadAddresses();
  }, [session]);

  const {
    addresses,
    selectedAddressId,
    loadingAddresses,
    addressError,
    isExpress,
    shippingFee,
    shippingInfo,
    loadingShipping,
    shippingError,
    paymentMethod,
    customerNote,
    isSubmitting,
    orderError,
    createdOrder,
    cartSyncWarning,
  } = state;

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    try {
      await session.submitOrder(items);
    } catch {
      // Error message is already published to session state
    }
  };

  // ── SUCCESS CONFIRMATION VIEW (Luôn ưu tiên hiển thị khi đã có createdOrder) ──
  if (createdOrder) {
    const isVietQr = createdOrder.paymentMethod === "VIETQR";
    const paymentCfg = getPaymentStatusConfig(createdOrder.paymentStatus);
    const showQr = isVietQr
      && createdOrder.status === "PENDING"
      && createdOrder.paymentStatus === "UNCONFIRMED";

    return (
      <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[56rem] w-full mx-auto flex-1 flex flex-col animate-fadeIn">
        <div className="flex-1 rounded-[3rem] sm:rounded-[4rem] relative p-[14px] sm:p-[22px]
          bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
          shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex flex-col">
          <div className="w-full flex-1 bg-[#ECE8E1] rounded-[2.5rem] sm:rounded-[3.5rem] p-6 sm:p-10 flex flex-col gap-6
            shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">
            {/* Header Status */}
            <div className="text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#E2DACF] flex items-center justify-center text-3xl
                shadow-[inset_4px_4px_8px_rgba(125,115,100,0.3),_inset_-2px_-2px_5px_rgba(255,255,255,0.8)]">
                <ShoppingCartIcon size={28} className="text-[#849CA9]" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-serif text-[#332E29] tracking-wide">
                {isVietQr ? "Đơn hàng đã được tạo" : "Đặt hàng thành công!"}
              </h1>
              <p className="text-sm text-[#7A7369]">
                Mã đơn hàng: <span className="font-mono font-bold text-[#332E29]">#{createdOrder.id}</span>
                {" • "}
                Trạng thái: <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E2DACF] text-[#7A7369]">{createdOrder.status}</span>
                {" • "}
                Thanh toán: <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${paymentCfg.colorClass}`}>{paymentCfg.label}</span>
              </p>
            </div>

            {/* Cart sync warning banner if refreshCart failed */}
            {cartSyncWarning && (
              <div role="status" className="p-3 rounded-2xl bg-[#EBE7E0] border border-[#DED9D0] text-[#7A7369] text-xs flex items-center justify-between gap-2">
                <span>Đơn hàng đã được lưu trên hệ thống. Giỏ hàng chưa thể cập nhật tự động do kết nối mạng.</span>
                <button
                  type="button"
                  onClick={() => refreshCart?.()}
                  className="underline font-bold text-xs hover:text-[#332E29]"
                >
                  Làm mới giỏ hàng
                </button>
              </div>
            )}

            {/* VIETQR specific instructions */}
            {showQr && (
              <div className="p-6 rounded-3xl bg-[#F3EFEB] border border-white/60 text-center space-y-4
                shadow-[6px_6px_15px_rgba(135,125,110,0.12),_-4px_-4px_12px_rgba(255,255,255,0.8)]">
                <div className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#E9E4DB] text-[#849CA9]">
                  Chờ xác nhận thanh toán
                </div>
                <p className="text-sm text-[#7A7369] max-w-md mx-auto">
                  Vui lòng quét mã VietQR bên dưới bằng ứng dụng ngân hàng để hoàn tất thanh toán cho đơn hàng.
                </p>

                {createdOrder.qrCodeData ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="p-4 bg-white rounded-2xl shadow-inner inline-block">
                      <img
                        src={createdOrder.qrCodeData}
                        alt={`Mã VietQR cho đơn hàng #${createdOrder.id}`}
                        className="w-56 h-56 sm:w-64 sm:h-64 object-contain mx-auto"
                      />
                    </div>
                    <p className="text-xs text-[#A39B8F] italic">
                      Số tiền: <strong className="font-mono text-[#332E29]">{createdOrder.totalAmount?.toLocaleString("vi-VN")}đ</strong>
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#D48A7A]">Đang chuẩn bị mã thanh toán QR...</p>
                )}

                <p className="text-xs text-[#A39B8F]">
                  * Đơn hàng vẫn chờ xử lý cho đến khi cửa hàng xác nhận thanh toán.
                </p>
              </div>
            )}

            {/* COD specific message */}
            {!isVietQr && (
              <div className="p-5 rounded-3xl bg-[#F3EFEB] border border-white/60 text-center
                shadow-[6px_6px_15px_rgba(135,125,110,0.12),_-4px_-4px_12px_rgba(255,255,255,0.8)]">
                <p className="text-sm text-[#7A7369]">
                  Cảm ơn bạn đã đặt hàng tại <strong className="font-serif text-[#332E29]">Min Embroidery</strong>! Chúng tôi sẽ sớm liên hệ qua số điện thoại để xác nhận và giao hàng cho bạn.
                </p>
              </div>
            )}

            {/* Order Details snapshot */}
            <div className="p-5 rounded-3xl bg-[#EBE7E0] space-y-3 text-sm
              shadow-[inset_3px_3px_8px_rgba(125,115,100,0.2),_inset_-2px_-2px_6px_rgba(255,255,255,0.7)]">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#A39B8F]">Thông tin giao hàng</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#332E29]">
                <div>
                  <span className="text-[#7A7369]">Người nhận: </span>
                  <strong>{createdOrder.customerName}</strong> ({createdOrder.customerPhone})
                </div>
                <div>
                  <span className="text-[#7A7369]">Phương thức: </span>
                  <strong>{createdOrder.paymentMethod === "VIETQR" ? "Chuyển khoản VietQR" : "Thanh toán khi nhận hàng (COD)"}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#7A7369]">Địa chỉ: </span>
                  <span>{createdOrder.shippingAddress}</span>
                </div>
                <div>
                  <span className="text-[#7A7369]">Vận chuyển: </span>
                  <span>{createdOrder.isExpressShipping ? "Hỏa tốc" : "Tiêu chuẩn"} ({createdOrder.shippingFee?.toLocaleString("vi-VN")}đ)</span>
                </div>
                <div>
                  <span className="text-[#7A7369]">Tổng thanh toán: </span>
                  <strong className="font-mono text-[#849CA9] text-base">{createdOrder.totalAmount?.toLocaleString("vi-VN")}đ</strong>
                </div>
              </div>
            </div>

            {/* Navigation CTA */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate("/orders")}
                className="flex-1 py-3.5 rounded-2xl bg-[#849CA9] text-white font-bold tracking-wider text-sm uppercase
                  shadow-[inset_2px_2px_4px_rgba(255,255,255,0.3),_4px_6px_15px_rgba(132,156,169,0.4)]
                  hover:bg-[#708A96] transition-all text-center"
              >
                Xem đơn hàng của tôi
              </button>
              <button
                type="button"
                onClick={() => navigate("/products")}
                className="flex-1 py-3.5 rounded-2xl bg-[#F3EFEB] text-[#7A7369] font-medium text-sm
                  shadow-[3px_3px_8px_rgba(135,125,110,0.15),_-3px_-3px_8px_rgba(255,255,255,0.8)]
                  hover:bg-[#EBE7E0] transition-all text-center"
              >
                Tiếp tục mua sắm
              </button>
            </div>

          </div>
        </div>
      </div>
    );
  }

  // ── EMPTY CART VIEW ──
  if (items.length === 0) {
    return (
      <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[50rem] w-full mx-auto flex-1 flex flex-col animate-fadeIn">
        <div className="flex-1 min-h-[50vh] rounded-[3rem] p-[14px] sm:p-[22px]
          bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
          shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85)] flex">
          <div className="w-full h-full bg-[#ECE8E1] rounded-[2.5rem] flex flex-col items-center justify-center gap-5 text-center p-8
            shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">
            <div className="w-20 h-24 rounded-t-[3rem] rounded-b-[1rem] bg-[#E2DACF]
              shadow-[inset_5px_5px_12px_rgba(125,115,100,0.3),_inset_-2px_-2px_6px_rgba(255,255,255,0.8)]
              flex items-center justify-center text-3xl">
              <ShoppingCartIcon size={30} className="text-[#849CA9]" />
            </div>
            <h1 className="text-2xl font-serif text-[#332E29]">Giỏ hàng của bạn đang trống</h1>
            <p className="text-sm text-[#A39B8F] italic">Vui lòng chọn sản phẩm vào giỏ hàng trước khi tiến hành thanh toán.</p>
            <button
              onClick={() => navigate("/products")}
              className="px-8 py-3 rounded-2xl text-sm font-bold text-white bg-[#849CA9]
                shadow-[4px_6px_15px_rgba(132,156,169,0.4)] hover:bg-[#708A96] transition-all uppercase tracking-wider"
            >
              Xem sản phẩm
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Preview subtotal & total
  const previewSubtotal = cart?.totalAmount || 0;
  const previewTotal = shippingFee !== null ? previewSubtotal + shippingFee : previewSubtotal;
  const canSubmitOrder = session.canSubmit(items);

  return (
    <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[90rem] w-full mx-auto flex-1 flex flex-col animate-fadeIn">
      <div className="flex-1 rounded-[3rem] sm:rounded-[4rem] relative p-[14px] sm:p-[22px]
        bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
        shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex flex-col">
        <div className="w-full flex-1 bg-[#ECE8E1] rounded-[2.5rem] sm:rounded-[3rem] relative flex flex-col lg:flex-row gap-8 p-6 sm:p-10
          shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">
          {/* ── LEFT COLUMN: Address + Shipping + Payment + Note ── */}
          <div className="flex-1 flex flex-col gap-6 min-w-0">
            <div className="border-b border-[#DED9D0]/80 pb-4">
              <h1 className="text-2xl sm:text-3xl font-serif text-[#332E29] tracking-wide">Thanh toán đơn hàng</h1>
              <p className="text-xs text-[#A39B8F] mt-1">Hoàn tất các thông tin dưới đây để tiến hành đặt hàng.</p>
            </div>

            {/* Error Banner */}
            {orderError && (
              <div role="alert" className="p-4 rounded-2xl bg-[#D48A7A]/15 border border-[#D48A7A]/40 text-[#D48A7A] text-sm flex items-start justify-between gap-3">
                <span>{orderError}</span>
                <button
                  type="button"
                  onClick={session.clearOrderError}
                  className="text-xs underline hover:opacity-80"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* SECTION 1: Address Selection */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#F3EFEB] border border-white/60
              shadow-[6px_6px_15px_rgba(135,125,110,0.12),_-4px_-4px_12px_rgba(255,255,255,0.8)] space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#7A7369] flex items-center gap-2">
                  <MapPinIcon className="text-[#849CA9] flex-shrink-0" /> 1. Địa chỉ nhận hàng
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/addresses")}
                  className="text-xs font-semibold text-[#849CA9] hover:underline"
                >
                  Quản lý địa chỉ →
                </button>
              </div>

              {loadingAddresses ? (
                <p className="text-xs text-[#A39B8F] italic py-2">Đang tải danh sách địa chỉ...</p>
              ) : addressError ? (
                <div className="text-xs text-[#D48A7A] py-2 flex items-center gap-2">
                  <span>{addressError}</span>
                  <button type="button" onClick={session.loadAddresses} className="underline text-xs">Thử lại</button>
                </div>
              ) : addresses.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#EBE7E0] text-center space-y-2">
                  <p className="text-xs text-[#7A7369]">
                    Bạn chưa có địa chỉ giao hàng.<br />Thêm địa chỉ để tiếp tục đặt hàng.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/addresses")}
                    className="px-4 py-2 rounded-xl bg-[#849CA9] text-white text-xs font-bold hover:bg-[#708A96] transition-all"
                  >
                    + Thêm địa chỉ
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {addresses.map((addr) => {
                    const isSelected = addr.id === selectedAddressId;
                    const fullLoc = [addr.detailAddress, addr.ward, addr.district, addr.province].filter(Boolean).join(", ");
                    return (
                      <div
                        key={addr.id}
                        onClick={() => session.selectAddress(addr.id)}
                        className={`p-4 rounded-2xl cursor-pointer transition-all border flex items-start gap-3 ${
                          isSelected
                            ? "bg-[#ECE8E1] border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(125,115,100,0.2)]"
                            : "bg-[#EBE7E0]/60 border-transparent hover:bg-[#EBE7E0]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="selectedAddress"
                          checked={isSelected}
                          onChange={() => session.selectAddress(addr.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 text-[#849CA9] focus:ring-[#849CA9]"
                        />
                        <div className="flex-1 text-xs sm:text-sm">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[#332E29]">{addr.customerName}</span>
                            <span className="text-[#7A7369] font-mono">({addr.phone})</span>
                            {addr.isDefault && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#849CA9]/20 text-[#849CA9]">
                                Mặc định
                              </span>
                            )}
                          </div>
                          <p className="text-[#7A7369] mt-1 text-xs">{fullLoc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SECTION 2: Shipping Method */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#F3EFEB] border border-white/60
              shadow-[6px_6px_15px_rgba(135,125,110,0.12),_-4px_-4px_12px_rgba(255,255,255,0.8)] space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#7A7369] flex items-center gap-2">
                <TruckIcon className="text-[#849CA9] flex-shrink-0" /> 2. Phương thức vận chuyển
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Standard */}
                <div
                  onClick={() => session.setExpress(false)}
                  className={`p-4 rounded-2xl cursor-pointer transition-all border flex items-start gap-3 ${
                    !isExpress
                      ? "bg-[#ECE8E1] border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(125,115,100,0.2)]"
                      : "bg-[#EBE7E0]/60 border-transparent hover:bg-[#EBE7E0]"
                  }`}
                >
                  <input
                    type="radio"
                    name="shippingOption"
                    checked={!isExpress}
                    onChange={() => session.setExpress(false)}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 text-[#849CA9] focus:ring-[#849CA9]"
                  />
                  <div>
                    <div className="font-bold text-[#332E29] text-sm">Giao hàng tiêu chuẩn</div>
                    <p className="text-sm text-[#7A7369] mt-0.5">Dự kiến 2–4 ngày làm việc</p>
                  </div>
                </div>

                {/* Express */}
                <div
                  onClick={() => session.setExpress(true)}
                  className={`p-4 rounded-2xl cursor-pointer transition-all border flex items-start gap-3 ${
                    isExpress
                      ? "bg-[#ECE8E1] border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(125,115,100,0.2)]"
                      : "bg-[#EBE7E0]/60 border-transparent hover:bg-[#EBE7E0]"
                  }`}
                >
                  <input
                    type="radio"
                    name="shippingOption"
                    checked={isExpress}
                    onChange={() => session.setExpress(true)}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 text-[#849CA9] focus:ring-[#849CA9]"
                  />
                  <div>
                    <div className="font-bold text-[#332E29] text-sm">Giao hàng hỏa tốc</div>
                    <p className="text-sm text-[#7A7369] mt-0.5">Dự kiến giao trong 24 giờ</p>
                  </div>
                </div>
              </div>

              {/* Shipping fee feedback */}
              <div className="text-xs pt-1">
                {loadingShipping ? (
                  <p className="text-[#849CA9] italic flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-[#849CA9]/30 border-t-[#849CA9] animate-spin" aria-hidden="true" />
                    Đang tính phí vận chuyển...
                  </p>
                ) : shippingError ? (
                  <div className="text-[#D48A7A] flex items-center justify-between">
                    <span>Lỗi tính phí: {shippingError}</span>
                    <button
                      type="button"
                      onClick={session.calculateShipping}
                      className="underline ml-2"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : shippingFee !== null ? (
                  <div className="text-[#7A7369] flex justify-between items-center bg-[#EBE7E0]/50 p-2.5 rounded-xl">
                    <span>Phí vận chuyển ({shippingInfo?.deliveryType || (isExpress ? "Hỏa tốc" : "Tiêu chuẩn")}):</span>
                    <strong className="font-mono text-[#332E29]">{shippingFee.toLocaleString("vi-VN")}đ</strong>
                  </div>
                ) : (
                  <p className="text-[#A39B8F] italic">Vui lòng chọn địa chỉ nhận hàng để tính phí vận chuyển.</p>
                )}
              </div>
            </div>

            {/* SECTION 3: Payment Method */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#F3EFEB] border border-white/60
              shadow-[6px_6px_15px_rgba(135,125,110,0.12),_-4px_-4px_12px_rgba(255,255,255,0.8)] space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#7A7369] flex items-center gap-2">
                <CreditCardIcon className="text-[#849CA9] flex-shrink-0" /> 3. Phương thức thanh toán
              </h2>

              <div className="space-y-3">
                {/* COD */}
                <div
                  onClick={() => session.setPaymentMethod("COD")}
                  className={`p-4 rounded-2xl cursor-pointer transition-all border flex items-start gap-3 ${
                    paymentMethod === "COD"
                      ? "bg-[#ECE8E1] border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(125,115,100,0.2)]"
                      : "bg-[#EBE7E0]/60 border-transparent hover:bg-[#EBE7E0]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="COD"
                    checked={paymentMethod === "COD"}
                    onChange={() => session.setPaymentMethod("COD")}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 text-[#849CA9] focus:ring-[#849CA9]"
                  />
                  <div className="text-sm">
                    <span className="font-bold text-[#332E29]">Thanh toán khi nhận hàng (COD)</span>
                    <p className="text-sm text-[#7A7369] mt-0.5">Thanh toán trực tiếp khi đơn hàng được giao đến.</p>
                  </div>
                </div>

                {/* VIETQR */}
                <div
                  onClick={() => session.setPaymentMethod("VIETQR")}
                  className={`p-4 rounded-2xl cursor-pointer transition-all border flex items-start gap-3 ${
                    paymentMethod === "VIETQR"
                      ? "bg-[#ECE8E1] border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(125,115,100,0.2)]"
                      : "bg-[#EBE7E0]/60 border-transparent hover:bg-[#EBE7E0]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="VIETQR"
                    checked={paymentMethod === "VIETQR"}
                    onChange={() => session.setPaymentMethod("VIETQR")}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 text-[#849CA9] focus:ring-[#849CA9]"
                  />
                  <div className="text-sm">
                    <span className="font-bold text-[#332E29]">Thanh toán qua VietQR</span>
                    <p className="text-sm text-[#7A7369] mt-0.5">Quét mã VietQR bằng ứng dụng ngân hàng sau khi đặt hàng.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 4: Customer Note */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#F3EFEB] border border-white/60
              shadow-[6px_6px_15px_rgba(135,125,110,0.12),_-4px_-4px_12px_rgba(255,255,255,0.8)] space-y-2">
              <label htmlFor="customerNote" className="text-xs font-bold uppercase tracking-wider text-[#7A7369]">
                Ghi chú cho đơn hàng (không bắt buộc)
              </label>
              <textarea
                id="customerNote"
                rows="2"
                value={customerNote}
                onChange={(e) => session.setCustomerNote(e.target.value)}
                placeholder="Ví dụ: Giao trong giờ hành chính, vui lòng gọi trước khi giao."
                className="w-full px-4 py-2.5 rounded-2xl bg-[#ECE8E1] border border-transparent focus:border-[#849CA9] focus:outline-none text-sm sm:text-base text-[#332E29] placeholder-[#A39B8F] resize-none
                  shadow-[inset_2px_2px_4px_rgba(125,115,100,0.15)]"
              />
            </div>

          </div>

          {/* ── RIGHT COLUMN: Order Summary ── */}
          <div className="w-full lg:w-96 flex-shrink-0">
            <div className="bg-[#EBE7E0] rounded-3xl p-6 sm:p-8 flex flex-col gap-5 sticky top-28
              shadow-[8px_8px_20px_rgba(135,125,110,0.2),_-5px_-5px_15px_rgba(255,255,255,0.8),_inset_1px_1px_2px_rgba(255,255,255,0.9)]">
              <h2 className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.2em]">Tóm tắt đơn hàng ({items.length})</h2>

              {/* Items scroll */}
              <div className="max-h-60 overflow-y-auto space-y-3 pr-1 text-xs">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 py-2 border-b border-[#DED9D0]/60 last:border-0">
                    <div className="w-12 h-12 rounded-xl bg-[#E9E4DB] flex-shrink-0 p-1 shadow-inner">
                      <img
                        src={item.productImage}
                        alt={item.productName}
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => { e.target.src = "https://placehold.co/80x80?text=MIN"; }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-serif text-[#332E29] truncate">{item.productName}</p>
                      <p className="text-[#A39B8F] font-mono">
                        {item.quantity} × {item.productPrice?.toLocaleString("vi-VN")}đ
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[#332E29]">
                      {item.subtotal?.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                ))}
              </div>

              {/* Calculations */}
              <div className="space-y-2.5 pt-2 border-t border-[#DED9D0]">
                <div className="flex justify-between text-xs text-[#7A7369]">
                  <span>Tạm tính tiền hàng:</span>
                  <span className="font-mono">{previewSubtotal.toLocaleString("vi-VN")}đ</span>
                </div>
                <div className="flex justify-between text-xs text-[#7A7369]">
                  <span>Phí vận chuyển ({shippingInfo?.deliveryType || (isExpress ? "Hỏa tốc" : "Tiêu chuẩn")}):</span>
                  <span className="font-mono">
                    {loadingShipping
                      ? "Đang tính..."
                      : shippingFee !== null
                      ? `${shippingFee.toLocaleString("vi-VN")}đ`
                      : "Chưa tính"}
                  </span>
                </div>

                <div className="w-full h-px bg-gradient-to-r from-transparent via-[#DED9D0] to-transparent my-1" />

                <div className="flex justify-between items-end">
                  <span className="text-sm font-bold text-[#332E29]">Tổng thanh toán:</span>
                  <span className="text-2xl font-bold font-mono text-[#849CA9]">
                    {loadingShipping
                      ? "Đang tính..."
                      : `${previewTotal.toLocaleString("vi-VN")}đ`}
                  </span>
                </div>
                <p className="text-[10px] text-[#A39B8F] italic text-right">
                  Tổng thanh toán đã bao gồm phí vận chuyển hiển thị ở trên.
                </p>
              </div>

              {/* Submit CTA */}
              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={!canSubmitOrder}
                className="w-full py-4 rounded-2xl bg-[#849CA9] text-white font-bold tracking-widest text-sm uppercase
                  shadow-[inset_2px_2px_4px_rgba(255,255,255,0.3),_inset_-2px_-2px_4px_rgba(0,0,0,0.1),_4px_6px_15px_rgba(132,156,169,0.4)]
                  hover:bg-[#708A96] hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none transition-all"
              >
                {isSubmitting ? "Đang xử lý..." : "Đặt hàng ngay"}
              </button>

              <button
                type="button"
                onClick={() => navigate("/cart")}
                className="w-full py-2.5 rounded-2xl text-[#849CA9] font-medium text-xs text-center hover:bg-[#DED9D0]/40 transition-all"
              >
                ← Quay lại giỏ hàng
              </button>

            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
