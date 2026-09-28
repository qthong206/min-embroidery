import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { adminAiMonitoringApi } from "../../services/adminAiMonitoringApi";
import { apiError } from "../../services/apiError";

const number = (value) => Number(value || 0).toLocaleString("vi-VN");
const dateTime = (value) => value ? new Date(value).toLocaleString("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
}) : "—";

function MetricList({ title, rows, unit, productLinks = false }) {
  return (
    <section className="rounded-[1.5rem] border border-[#D5C9B9]/70 bg-[#F8F5F0] p-5 min-w-0">
      <h2 className="font-serif text-xl text-[#332E29] mb-4">{title}</h2>
      {rows?.length ? (
        <ol className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="flex justify-between gap-3 border-b border-[#D5C9B9]/50 pb-3 last:border-0 last:pb-0 text-sm">
              {productLinks ? <Link className="min-w-0 text-[#332E29] hover:text-[#607F91] underline-offset-2 hover:underline" to={`/product/${row.id}`}>{row.name}</Link>
                : <span className="min-w-0 text-[#332E29]">{row.name}</span>}
              <span className="shrink-0 text-[#7A7369]">{number(row.count)} {unit}</span>
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-[#7A7369]">Chưa có dữ liệu.</p>}
    </section>
  );
}

export default function AdminAiMonitoring() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const detailRequest = useRef(0);

  async function loadOverview() {
    setLoading(true);
    setError("");
    setOverview(null);
    try {
      setOverview(await adminAiMonitoringApi.getOverview());
    } catch (cause) {
      setError(apiError(cause).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminAiMonitoringApi.getOverview()
      .then((result) => { if (active) setOverview(result); })
      .catch((cause) => { if (active) setError(apiError(cause).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function openConversation(id) {
    const request = ++detailRequest.current;
    setSelectedId(id);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const result = await adminAiMonitoringApi.getConversation(id);
      if (request === detailRequest.current) setDetail(result);
    } catch (cause) {
      if (request === detailRequest.current) setDetailError(apiError(cause).message);
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  function closeConversation() {
    detailRequest.current++;
    setSelectedId(null);
    setDetail(null);
  }

  return <AdminAiMonitoringView {...{ overview, loading, error, selectedId, detail, detailLoading, detailError }}
    onRetryOverview={loadOverview} onOpenConversation={openConversation} onCloseConversation={closeConversation} />;
}

export function AdminAiMonitoringView({ overview, loading, error, selectedId, detail, detailLoading,
  detailError, onRetryOverview, onOpenConversation, onCloseConversation }) {
  return (
    <div className="space-y-7 min-w-0 text-[#332E29]">
      <header>
        <p className="text-xs uppercase font-semibold tracking-[0.18em] text-[#849CA9]">Theo dõi hoạt động</p>
        <h1 className="font-serif text-3xl sm:text-4xl mt-2">AI &amp; Trợ lý</h1>
        <p className="mt-2 text-[15px] text-[#7A7369]">Số liệu từ hội thoại, sản phẩm đã gợi ý và lượt xem được ghi nhận.</p>
      </header>

      {loading && <p role="status" className="rounded-2xl bg-[#F8F5F0] p-5 text-[#7A7369]">Đang tải dữ liệu theo dõi...</p>}
      {error && <div role="alert" className="rounded-2xl border border-[#D48A7A] bg-[#F8F5F0] p-5 text-[#7A7369]">{error} <button type="button" className="ml-2 font-semibold text-[#607F91] underline" onClick={onRetryOverview}>Thử lại</button></div>}
      {!loading && overview && <>
        <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {[
            ["Cuộc hội thoại", overview.conversationCount],
            ["Hội thoại có đăng nhập", overview.registeredConversationCount],
            ["Hội thoại của khách", overview.guestConversationCount],
            ["Tin nhắn người dùng", overview.userMessageCount],
            ["Lượt gợi ý sản phẩm", overview.suggestedProductCount],
            ["Lượt xem sản phẩm", overview.productViewCount],
          ].map(([label, value]) => (
            <div key={label} className="rounded-[1.5rem] border border-[#D5C9B9]/70 bg-[#F8F5F0] p-4 sm:p-5">
              <p className="text-sm text-[#7A7369]">{label}</p>
              <p className="font-serif text-2xl sm:text-3xl mt-2">{number(value)}</p>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <MetricList title="Sản phẩm được trợ lý gợi ý" rows={overview.topSuggestedProducts} unit="lượt" productLinks />
          <MetricList title="Sản phẩm được xem nhiều" rows={overview.topViewedProducts} unit="lượt" productLinks />
          <MetricList title="Danh mục được quan tâm" rows={overview.topViewedCategories} unit="lượt xem" />
        </div>

        <section className="rounded-[1.5rem] border border-[#D5C9B9]/70 bg-[#F8F5F0] p-4 sm:p-5 min-w-0">
          <h2 className="font-serif text-2xl mb-4">Hội thoại gần đây</h2>
          {!overview.recentConversations?.length ? <p className="text-sm text-[#7A7369]">Chưa có cuộc hội thoại nào.</p> : (
            <div className="space-y-2">
              {overview.recentConversations.map((conversation) => (
                <button key={conversation.id} type="button" onClick={() => onOpenConversation(conversation.id)}
                  className={`w-full text-left rounded-xl border p-3 sm:p-4 hover:border-[#849CA9] focus-visible:outline-2 focus-visible:outline-[#849CA9] ${selectedId === conversation.id ? "border-[#849CA9] bg-[#E9EEF0]" : "border-[#D5C9B9]/60 bg-white/60"}`}>
                  <span className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <strong className="text-[#332E29]">{conversation.userName || "Khách"}</strong>
                    <span className="text-[#7A7369]">{dateTime(conversation.startedAt)} · {number(conversation.messageCount)} tin nhắn</span>
                  </span>
                  <span className="block mt-2 text-sm text-[#7A7369] break-words line-clamp-2">{conversation.latestQuestion || conversation.firstQuestion || "Chưa có câu hỏi"}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {selectedId && <section className="rounded-[1.5rem] border border-[#D5C9B9]/70 bg-[#F8F5F0] p-4 sm:p-5" aria-label="Chi tiết hội thoại">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-serif text-2xl">Chi tiết hội thoại #{selectedId}</h2>
            <button type="button" onClick={onCloseConversation} className="text-sm text-[#607F91] underline">Đóng</button>
          </div>
          {detailLoading && <p role="status" className="text-sm text-[#7A7369]">Đang tải hội thoại...</p>}
          {detailError && <div role="alert" className="text-sm text-[#A45F52]">{detailError} <button type="button" onClick={() => onOpenConversation(selectedId)} className="ml-2 underline">Thử lại</button></div>}
          {detail && (detail.messages?.length ? <div className="space-y-3">
            {detail.messages.map((message) => <article key={message.id} className="rounded-xl border border-[#D5C9B9]/50 bg-white/60 p-4">
              <div className="flex justify-between gap-2 text-xs text-[#7A7369]"><strong className="uppercase tracking-wide">{message.role === "USER" ? "Khách hàng" : "Trợ lý"}</strong><time>{dateTime(message.createdAt)}</time></div>
              <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{message.content}</p>
              {!!message.recommendedProducts?.length && <div className="mt-3 border-t border-[#D5C9B9]/60 pt-3 text-sm">
                <p className="font-semibold mb-1">Sản phẩm đã gợi ý</p>
                <div className="flex flex-wrap gap-2">{message.recommendedProducts.map((product, index) => <Link key={`${product.id}-${index}`} to={`/product/${product.id}`} className="rounded-lg border border-[#849CA9]/60 px-3 py-1 text-[#607F91] hover:bg-[#E9EEF0]">{product.name}</Link>)}</div>
              </div>}
            </article>)}
          </div> : <p className="text-sm text-[#7A7369]">Hội thoại chưa có tin nhắn.</p>)}
        </section>}
      </>}
    </div>
  );
}
