import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AccountCenterShell from "../components/AccountCenterShell";
import { AlertCircleIcon, CreditCardIcon, PackageIcon, TruckIcon } from "../components/CustomerIcon";
import { apiError } from "../services/apiError";
import { createMyOrdersSession } from "../services/createMyOrdersSession";
import { orderApi } from "../services/orderApi";
import { canCustomerCancelOrder, getPaymentStatusConfig, getStatusConfig } from "../services/orderStatusConfig";
import { completedOrderProductIds, loadProductReviewEligibility, reviewActionForOrder } from "../services/orderReviewEligibility";
import { reviewApi } from "../services/reviewApi";

const money = (value) => value == null ? "—" : `${Number(value).toLocaleString("vi-VN")}đ`;
const date = (value) => value ? new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function Badge({ config }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${config.colorClass}`}>{config.label}</span>;
}

function OrderCard({ order, state, session, onOpen, reviewAction, onReview }) {
  const confirming = state.cancelConfirmId === Number(order.id);
  const cancelling = state.cancellingId === Number(order.id);
  const cancelError = state.cancelError?.id === Number(order.id) ? state.cancelError : null;
  const stop = (callback) => (event) => { event.stopPropagation(); callback(); };

  return (
    <article tabIndex={0} role="link" onClick={() => onOpen(order.id)}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(order.id); } }}
      className="cursor-pointer rounded-3xl border border-[#D5C9B9]/70 bg-[#F3EFEB]/80 p-5 shadow-[0_5px_18px_rgba(135,125,110,0.07)] transition hover:border-[#849CA9]/55 hover:bg-[#F3EFEB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-lg font-bold text-[#332E29]">Đơn #{order.id}</h2>
            <Badge config={getStatusConfig(order.status)} />
            <Badge config={getPaymentStatusConfig(order.paymentStatus)} />
          </div>
          <p className="mt-1 text-sm text-[#7A7369]">Ngày đặt: {date(order.createdAt)}</p>
        </div>
        <strong className="text-lg text-[#849CA9]">{money(order.totalAmount)}</strong>
      </div>
      <div className="mt-4 grid gap-2 border-t border-[#DED9D0]/75 pt-4 text-sm text-[#7A7369] sm:grid-cols-2 lg:grid-cols-3">
        <span className="flex items-center gap-2"><CreditCardIcon size={16} className="text-[#849CA9]" />{order.paymentMethod === "VIETQR" ? "Chuyển khoản VietQR" : "Thanh toán khi nhận hàng"}</span>
        <span className="flex items-center gap-2"><TruckIcon size={16} className="text-[#849CA9]" />{order.isExpressShipping ? "Giao hàng hỏa tốc" : "Giao hàng tiêu chuẩn"}</span>
        <span className="font-semibold text-[#332E29]">Trạng thái đơn hàng: {getStatusConfig(order.status).label}</span>
      </div>
      {order.status === "COMPLETED" && (
        <div className="mt-4 flex min-h-10 justify-end border-t border-[#DED9D0]/75 pt-4" onClick={(event) => event.stopPropagation()}>
          {reviewAction?.loading ? (
            <span className="text-xs text-[#A39B8F]" role="status">Đang kiểm tra đánh giá...</span>
          ) : reviewAction ? (
            <button type="button" onClick={stop(onReview)} className="rounded-xl border border-[#849CA9]/55 px-4 py-2 text-xs font-semibold text-[#849CA9] transition-colors hover:bg-[#849CA9] hover:text-white">
              {reviewAction.label}
            </button>
          ) : null}
        </div>
      )}
      {canCustomerCancelOrder(order) && (
        <div className="mt-4 border-t border-[#DED9D0]/75 pt-4" onClick={(event) => event.stopPropagation()}>
          {!confirming ? (
            <button type="button" onClick={stop(() => session.promptCancelOrder(order.id))} className="rounded-xl border border-[#D48A7A]/45 px-3 py-2 text-xs font-semibold text-[#D48A7A] hover:bg-[#D48A7A]/10">Hủy đơn</button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="mr-2 text-[#7A7369]">Bạn có chắc muốn hủy đơn này?</span>
              <button type="button" disabled={cancelling} onClick={stop(session.dismissCancelPrompt)} className="rounded-xl border border-[#D5C9B9] px-3 py-2">Không</button>
              <button type="button" disabled={cancelling} onClick={stop(() => session.cancelOrder(order.id))} className="rounded-xl bg-[#D48A7A] px-3 py-2 font-semibold text-white disabled:opacity-50">{cancelling ? "Đang hủy..." : "Xác nhận hủy"}</button>
            </div>
          )}
          {cancelError && <p role="alert" className="mt-2 text-xs text-[#D48A7A]">{cancelError.message}</p>}
        </div>
      )}
    </article>
  );
}

export default function MyOrders() {
  const navigate = useNavigate();
  const [session] = useState(() => createMyOrdersSession({ orderService: orderApi, normalizeError: apiError }));
  const [state, setState] = useState(session.getSnapshot());
  const productIds = useMemo(() => completedOrderProductIds(state.orders), [state.orders]);
  const eligibilityKey = productIds.join(",");
  const [eligibilityResult, setEligibilityResult] = useState({ key: null, byProduct: {} });

  useEffect(() => {
    const unsubscribe = session.subscribe(() => setState(session.getSnapshot()));
    session.loadOrders();
    return unsubscribe;
  }, [session]);

  useEffect(() => {
    let active = true;
    loadProductReviewEligibility(productIds, reviewApi).then((byProduct) => {
      if (active) setEligibilityResult({ key: eligibilityKey, byProduct });
    });
    return () => { active = false; };
  }, [eligibilityKey, productIds]);

  const retry = useCallback(() => session.loadOrders(), [session]);
  return (
    <AccountCenterShell>
      <section className="w-full rounded-3xl border border-[#D5C9B9]/70 bg-[#F3EFEB]/80 p-6 shadow-[0_8px_24px_rgba(135,125,110,0.07)] sm:p-10">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED9D0]/80 pb-5">
          <div><h1 className="font-serif text-3xl text-[#332E29]">Lịch sử mua hàng</h1>{!state.error && !state.loading && <p className="mt-1 text-sm text-[#7A7369]">{state.orders.length ? `${state.orders.length} đơn hàng — mới nhất trước` : "Bạn chưa có đơn hàng nào."}</p>}</div>
          <button type="button" onClick={() => navigate("/products")} className="rounded-xl border border-[#D5C9B9] px-4 py-2 text-sm font-semibold text-[#849CA9] hover:bg-[#EBE7E0]">Tiếp tục mua sắm</button>
        </header>
        {state.loading && <div className="flex justify-center py-16" role="status"><span className="h-8 w-8 animate-spin rounded-full border-2 border-[#849CA9] border-t-transparent" /></div>}
        {state.error && <div className="flex flex-col items-center gap-4 py-14 text-center"><AlertCircleIcon size={36} className="text-[#D48A7A]" /><p className="text-sm text-[#D48A7A]">{state.error}</p><button type="button" onClick={retry} className="rounded-xl bg-[#849CA9] px-5 py-2.5 text-sm font-semibold text-white">Thử lại</button></div>}
        {!state.loading && !state.error && state.orders.length === 0 && <div className="flex flex-col items-center gap-4 py-16 text-center"><PackageIcon size={42} className="text-[#849CA9]" /><h2 className="font-serif text-2xl text-[#332E29]">Chưa có đơn hàng nào</h2><p className="text-sm text-[#7A7369]">Hãy khám phá các sản phẩm thêu tay của Min Embroidery.</p></div>}
        {!state.loading && !state.error && state.orders.length > 0 && <div className="mt-6 space-y-4">{state.orders.map((order) => {
          const reviewAction = eligibilityResult.key === eligibilityKey
            ? reviewActionForOrder(order, eligibilityResult.byProduct)
            : order.status === "COMPLETED" ? { loading: true } : null;
          return <OrderCard key={order.id} order={order} state={state} session={session} reviewAction={reviewAction}
            onOpen={(id) => navigate(`/account/orders/${id}`)}
            onReview={() => reviewAction?.directToProduct
              ? navigate(`/product/${reviewAction.productId}#product-reviews`)
              : navigate(`/account/orders/${order.id}#order-products`)} />;
        })}</div>}
      </section>
    </AccountCenterShell>
  );
}
