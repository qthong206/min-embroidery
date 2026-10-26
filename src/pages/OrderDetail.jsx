import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import AccountCenterShell from "../components/AccountCenterShell";
import { apiError } from "../services/apiError";
import { orderApi } from "../services/orderApi";
import { getPaymentStatusConfig, getStatusConfig } from "../services/orderStatusConfig";
import { reviewApi } from "../services/reviewApi";
import { completedOrderProductIds, loadProductReviewEligibility } from "../services/orderReviewEligibility";

const money = (value) => value == null ? "—" : `${Number(value).toLocaleString("vi-VN")}đ`;
const date = (value) => value ? new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function Info({ label, children }) {
  return <div><dt className="text-xs font-bold uppercase tracking-wider text-[#A39B8F]">{label}</dt><dd className="mt-1 text-sm text-[#332E29]">{children}</dd></div>;
}

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState({ order: null, loading: true, error: null });
  const [eligibilityResult, setEligibilityResult] = useState({ key: null, byProduct: {} });

  useEffect(() => {
    let active = true;
    orderApi.getOrderStatus(id)
      .then((order) => { if (active) setState({ order, loading: false, error: null }); })
      .catch((error) => { if (active) setState({ order: null, loading: false, error: apiError(error).message }); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    const productIds = completedOrderProductIds(state.order ? [state.order] : []);
    const key = productIds.join(",");
    let active = true;
    loadProductReviewEligibility(productIds, reviewApi).then((byProduct) => {
      if (active) setEligibilityResult({ key, byProduct });
    });
    return () => { active = false; };
  }, [state.order]);

  useEffect(() => {
    if (state.order && location.hash === "#order-products") {
      requestAnimationFrame(() => document.getElementById("order-products")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, [state.order, location.hash]);

  if (state.loading) return <AccountCenterShell><div className="flex min-h-64 items-center justify-center" role="status"><span className="h-8 w-8 animate-spin rounded-full border-2 border-[#849CA9] border-t-transparent" /></div></AccountCenterShell>;
  if (!state.order) return <AccountCenterShell><div className="rounded-3xl border border-[#D5C9B9] p-10 text-center"><h1 className="font-serif text-2xl text-[#332E29]">Không thể tải đơn hàng</h1><p className="mt-2 text-sm text-[#D48A7A]">{state.error}</p><button type="button" onClick={() => navigate("/orders")} className="mt-5 text-sm font-semibold text-[#849CA9]">Quay lại lịch sử mua hàng</button></div></AccountCenterShell>;

  const order = state.order;
  const subtotal = Number(order.totalAmount || 0) - Number(order.shippingFee || 0);
  const eligibilityKey = completedOrderProductIds([order]).join(",");
  const eligibilityLoaded = eligibilityResult.key === eligibilityKey;
  const openProduct = (productId, reviews = false) => navigate(`/product/${productId}${reviews ? "#product-reviews" : ""}`);

  return (
    <AccountCenterShell>
      <main className="w-full space-y-6">
        <button type="button" onClick={() => navigate("/orders")} className="text-sm font-semibold text-[#849CA9] hover:text-[#332E29]">← Lịch sử mua hàng</button>
        <section className="rounded-3xl border border-[#D5C9B9]/70 bg-[#F3EFEB]/80 p-6 shadow-[0_8px_24px_rgba(135,125,110,0.07)] sm:p-9">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DED9D0]/80 pb-5">
            <div><p className="text-xs font-bold uppercase tracking-wider text-[#849CA9]">Chi tiết đơn hàng</p><h1 className="mt-1 font-serif text-3xl text-[#332E29]">Đơn #{order.id}</h1><p className="mt-1 text-sm text-[#7A7369]">Ngày đặt: {date(order.createdAt)}</p></div>
            <div className="flex flex-wrap gap-2"><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusConfig(order.status).colorClass}`}>{getStatusConfig(order.status).label}</span><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getPaymentStatusConfig(order.paymentStatus).colorClass}`}>{getPaymentStatusConfig(order.paymentStatus).label}</span></div>
          </header>

          <dl className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Info label="Trạng thái đơn hàng">{getStatusConfig(order.status).label}</Info>
            <Info label="Trạng thái thanh toán">{getPaymentStatusConfig(order.paymentStatus).label}</Info>
            <Info label="Phương thức thanh toán">{order.paymentMethod === "VIETQR" ? "Chuyển khoản VietQR" : "Thanh toán khi nhận hàng (COD)"}</Info>
            <Info label="Phương thức vận chuyển">{order.isExpressShipping ? "Giao hàng hỏa tốc" : "Giao hàng tiêu chuẩn"}</Info>
            <Info label="Địa chỉ nhận hàng">{order.shippingAddress}</Info>
            {order.customerNote && <Info label="Ghi chú đơn hàng">{order.customerNote}</Info>}
          </dl>
        </section>

        <section id="order-products" className="scroll-mt-28 rounded-3xl border border-[#D5C9B9]/70 bg-[#F3EFEB]/80 p-6 sm:p-9">
          <h2 className="font-serif text-2xl text-[#332E29]">Sản phẩm</h2>
          <div className="mt-4 divide-y divide-[#DED9D0]/75">
            {(order.items || []).map((item) => {
              const reviewEntry = eligibilityResult.byProduct[item.productId];
              const reviewState = reviewEntry?.status === "ready" ? reviewEntry.value : null;
              const canReview = order.status === "COMPLETED" && eligibilityLoaded && (reviewState?.eligible === true || Boolean(reviewState?.review));
              return <article key={`${item.productId}-${item.productName}`} className="flex flex-col gap-4 py-5 first:pt-2 sm:flex-row sm:items-center">
                <button type="button" onClick={() => openProduct(item.productId)} aria-label={`Xem ${item.productName}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#E9E4DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9]"><img src={item.productImage} alt="" className="h-full w-full object-cover" /></button>
                <div className="min-w-0 flex-1"><button type="button" onClick={() => openProduct(item.productId)} className="font-serif text-lg text-[#332E29] hover:text-[#849CA9] focus-visible:outline-none focus-visible:underline">{item.productName}</button><p className="mt-1 text-sm text-[#7A7369]">{item.quantity} × {money(item.price)}</p>{item.note && <p className="mt-1 text-xs italic text-[#A39B8F]">Ghi chú sản phẩm: {item.note}</p>}</div>
                <div className="flex min-h-16 flex-col items-start gap-2 sm:items-end"><strong className="text-[#332E29]">{money(item.subtotal)}</strong>{order.status === "COMPLETED" && !eligibilityLoaded ? <span className="text-xs text-[#A39B8F]" role="status">Đang kiểm tra đánh giá...</span> : canReview && <button type="button" onClick={() => openProduct(item.productId, true)} className="rounded-xl border border-[#849CA9]/50 px-3 py-2 text-xs font-semibold text-[#849CA9] hover:bg-[#849CA9] hover:text-white">{reviewState.review ? "Sửa đánh giá" : "Đánh giá sản phẩm"}</button>}</div>
              </article>;
            })}
          </div>
        </section>

        <section className="ml-auto max-w-md rounded-3xl border border-[#D5C9B9]/70 bg-[#F3EFEB]/80 p-6 text-sm">
          <div className="flex justify-between py-2 text-[#7A7369]"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
          <div className="flex justify-between py-2 text-[#7A7369]"><span>Phí vận chuyển</span><span>{money(order.shippingFee)}</span></div>
          <div className="mt-2 flex justify-between border-t border-[#DED9D0] pt-4 font-bold text-[#332E29]"><span>Tổng thanh toán</span><span className="text-lg text-[#849CA9]">{money(order.totalAmount)}</span></div>
        </section>
      </main>
    </AccountCenterShell>
  );
}
