import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { adminAiMonitoringApi } from "../../services/adminAiMonitoringApi";
import { BotIcon, SearchIcon } from "../../components/CustomerIcon";
import { apiError } from "../../services/apiError";
import AdminFaq from "./AdminFaq";
import AdminRecommendations from "./AdminRecommendations";

const number = (value) => Number(value || 0).toLocaleString("vi-VN");
const dateTime = (value) => value ? new Date(value).toLocaleString("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
}) : "—";

const STATUS_LABELS = { ACTIVE: "Đang mở", CLOSED: "Đã đóng", ESCALATED: "Chuyển tiếp" };
const STATUS_COLORS = {
  ACTIVE: "bg-green-100 text-green-800",
  CLOSED: "bg-[#E2DACF] text-[#7A7369]",
  ESCALATED: "bg-amber-100 text-amber-800",
};

function MetricList({ title, rows, unit, productLinks = false }) {
  return (
    <section className="admin-ai-ranking min-w-0">
      <h2 className="font-sans text-xl text-[#332E29] mb-4">{title}</h2>
      {rows?.length ? (
        <ol className="space-y-0">
          {rows.slice(0, 5).map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 h-10 border-b border-[#D5C9B9]/50 last:border-0 text-sm">
              {productLinks ? <Link title={row.name} className="min-w-0 truncate text-[#332E29] hover:text-[#607F91] underline-offset-2 hover:underline" to={`/product/${row.id}`}>{row.name}</Link>
                : <span title={row.name} className="min-w-0 truncate text-[#332E29]">{row.name}</span>}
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
  const [chatbotEnabled, setChatbotEnabled] = useState(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");

  // Conversation list state
  const [convPage, setConvPage] = useState(null);
  const [convLoading, setConvLoading] = useState(true);
  const [convError, setConvError] = useState("");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const debounceRef = useRef(null);

  // Detail state
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const detailRequest = useRef(0);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Load overview
  useEffect(() => {
    let active = true;
    adminAiMonitoringApi.getOverview()
      .then((result) => { if (active) setOverview(result); })
      .catch((cause) => { if (active) setError(apiError(cause).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    adminAiMonitoringApi.getSettings()
      .then((result) => { if (active) setChatbotEnabled(Boolean(result.enabled)); })
      .catch((cause) => { if (active) setSettingsError(apiError(cause).message); });
    return () => { active = false; };
  }, []);

  async function toggleChatbot() {
    if (chatbotEnabled === null || settingsSaving) return;
    setSettingsSaving(true);
    setSettingsError("");
    try {
      const result = await adminAiMonitoringApi.updateSettings({ enabled: !chatbotEnabled });
      setChatbotEnabled(Boolean(result.enabled));
    } catch (cause) {
      setSettingsError(apiError(cause).message);
    } finally {
      setSettingsSaving(false);
    }
  }

  // Load conversations
  const loadConversations = useCallback(async (p, s) => {
    setConvLoading(true);
    setConvError("");
    try {
      setConvPage(await adminAiMonitoringApi.searchConversations({ page: p, size: 10, search: s }));
    } catch (cause) {
      setConvError(apiError(cause).message);
    } finally {
      setConvLoading(false);
    }
  }, []);

  useEffect(() => { loadConversations(page, search); }, [page, search, loadConversations]);

  // Search debounce
  function handleSearchInput(value) {
    setSearchInput(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setSearch(value); setPage(0); }, 400);
  }

  // Open conversation detail
  async function openConversation(id) {
    const request = ++detailRequest.current;
    setSelectedId(id);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    setMobileShowDetail(true);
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
    setMobileShowDetail(false);
  }

  async function retryOverview() {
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

  return <AdminAiMonitoringView {...{
    overview, loading, error, chatbotEnabled, settingsSaving, settingsError, convPage, convLoading, convError, page, searchInput,
    selectedId, detail, detailLoading, detailError, mobileShowDetail,
  }}
    onRetryOverview={retryOverview} onOpenConversation={openConversation}
    onCloseConversation={closeConversation} onSearchInput={handleSearchInput}
    onPageChange={setPage} onRetryConversations={() => loadConversations(page, search)} onToggleChatbot={toggleChatbot} />;
}

export function AdminAiMonitoringView({
  overview, loading, error, chatbotEnabled, settingsSaving, settingsError, convPage, convLoading, convError, page, searchInput,
  selectedId, detail, detailLoading, detailError, mobileShowDetail,
  onRetryOverview, onOpenConversation, onCloseConversation, onSearchInput,
  onPageChange, onRetryConversations, onToggleChatbot = () => {},
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = ["conversations", "faq", "recommendations"].includes(requestedTab) ? requestedTab : "overview";
  const setActiveTab = (tab) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    if (tab === "overview") next.delete("tab"); else next.set("tab", tab);
    return next;
  });
  return (
    <div className="admin-ai-page space-y-6 min-w-0 text-[#332E29]">
      <header className="admin-ai-header flex flex-wrap items-center justify-between gap-4 border-b border-[#DED9D0]/70 pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-3"><BotIcon size={24} className="text-[#4F6875]" /><h1>AI &amp; Trợ lý</h1></div>
          <p className="mt-1 text-sm text-[#7A7369]">Số liệu từ hội thoại, sản phẩm đã gợi ý và lượt xem được ghi nhận.</p>
        </div>
        <div className="admin-chatbot-control">
          <span className="font-semibold">Chatbot</span>
          <span className="text-[#62564A]">{chatbotEnabled === null ? "Đang tải..." : chatbotEnabled ? "Đang bật" : "Đang tắt"}</span>
          <button type="button" role="switch" aria-checked={Boolean(chatbotEnabled)} disabled={chatbotEnabled === null || settingsSaving}
            onClick={onToggleChatbot} className={`admin-chatbot-switch ${chatbotEnabled ? "is-on" : ""}`}>
            <span aria-hidden="true" className="admin-chatbot-thumb" />
            <span className="sr-only">{chatbotEnabled ? "Tắt chatbot" : "Bật chatbot"}</span>
          </button>
          {settingsSaving && <span role="status" className="text-xs">Đang lưu...</span>}
          {settingsError && <p role="alert" className="text-sm text-[#934C3E]">{settingsError}</p>}
        </div>
      </header>

      <div role="tablist" aria-label="Nội dung AI và trợ lý" className="admin-ai-tabs flex gap-2 border-b border-[#D5C9B9]">
        {[['overview', 'Tổng quan'], ['conversations', 'Hội thoại'], ['faq', 'FAQ'], ['recommendations', 'Gợi ý']].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)} className={`px-4 py-2 text-sm font-semibold ${activeTab === id ? "border-b-2 border-[#607F91] text-[#607F91]" : "text-[#7A7369]"}`}>{label}</button>)}
      </div>
      {activeTab === "faq" && <AdminFaq />}
      {activeTab === "recommendations" && <AdminRecommendations />}
      {activeTab === "overview" && loading && <p role="status" className="rounded-2xl bg-[#F8F5F0] p-5 text-[#7A7369]">Đang tải dữ liệu theo dõi...</p>}
      {activeTab === "overview" && error && <div role="alert" className="rounded-2xl border border-[#D48A7A] bg-[#F8F5F0] p-5 text-[#7A7369]">{error} <button type="button" className="ml-2 font-semibold text-[#607F91] underline" onClick={onRetryOverview}>Thử lại</button></div>}
      {activeTab === "overview" && !loading && overview && <>
        <div className="admin-ai-kpis grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            ["Cuộc hội thoại", overview.conversationCount, `${number(overview.registeredConversationCount)} có đăng nhập · ${number(overview.guestConversationCount)} khách`],
            ["Tin nhắn người dùng", overview.userMessageCount, `Trung bình ${(overview.conversationCount > 0 ? overview.userMessageCount / overview.conversationCount : 0).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} tin mỗi hội thoại`],
            ["Lượt gợi ý sản phẩm", overview.suggestedProductCount, `Lượt xem sản phẩm: ${number(overview.productViewCount)}`],
            ["Tổng token đã dùng", overview.totalTokensUsed, "Theo số liệu nhà cung cấp trả về."],
          ].map(([label, value, note]) => (
            <div key={label} className="admin-ai-kpi">
              <p className="admin-kpi-label">{label}</p>
              <p className="admin-kpi-value">{number(value)}</p>
              <p className="admin-kpi-note">{note || "\u00a0"}</p>
            </div>
          ))}
        </div>
        <div className="admin-ai-rankings grid lg:grid-cols-3 gap-6">
          <MetricList title="Sản phẩm được trợ lý gợi ý" rows={overview.topSuggestedProducts} unit="lượt" productLinks />
          <MetricList title="Sản phẩm được xem nhiều" rows={overview.topViewedProducts} unit="lượt" productLinks />
          <MetricList title="Danh mục được quan tâm" rows={overview.topViewedCategories} unit="lượt xem" />
        </div>
      </>}
      {/* Two-column conversation area */}
      {activeTab === "conversations" && (
        <section className="admin-ai-conversations rounded-[1.5rem] border border-[#D5C9B9]/70 bg-[#F8F5F0] p-4 sm:p-5 min-w-0">
          <div className="admin-ai-conversation-columns flex flex-col lg:flex-row gap-4">

            {/* Left column — conversation list */}
            <div className={`admin-ai-conversation-list flex flex-col gap-3 ${mobileShowDetail ? "hidden lg:flex" : "flex"}`}>
              <div className="admin-reference-search">
                <SearchIcon size={17} />
                <input type="search" aria-label="Tìm kiếm hội thoại" placeholder="Tìm theo tên hoặc nội dung..." value={searchInput} onChange={(event) => onSearchInput(event.target.value)} />
              </div>

              {/* List with own scroll */}
<div className="admin-scroll flex-1 overflow-y-auto space-y-2 min-h-0 pr-2 pl-0.5 py-0.5" >                {convLoading && <p role="status" className="text-sm text-[#7A7369] p-3">Đang tải danh sách...</p>}
                {convError && <div role="alert" className="text-sm text-[#A45F52] p-3">{convError} <button type="button" onClick={onRetryConversations} className="ml-2 underline text-[#607F91]">Thử lại</button></div>}
                {!convLoading && !convError && (!convPage?.content?.length
                  ? <p className="text-sm text-[#7A7369] p-3">Chưa có hội thoại nào.</p>
                  : convPage.content.map((c) => (
                    <button key={c.id} type="button" onClick={() => onOpenConversation(c.id)}
                      className={`admin-ai-conversation-row w-full text-left rounded-xl border p-2.5 transition-colors hover:border-[#849CA9] focus-visible:outline-2 focus-visible:outline-[#849CA9] ${selectedId === c.id ? "border-[#849CA9] bg-[#E9EEF0]" : "border-[#D5C9B9]/60 bg-white/60"}`}>
                      <span className="admin-ai-conversation-meta">
                        <strong className="min-w-0 truncate text-[#332E29]" title={c.guest ? "Khách" : `Tài khoản: ${c.userName || "Chưa có tên"}`}>{c.guest ? "Khách" : `Tài khoản: ${c.userName || "Chưa có tên"}`}</strong>
                        <time>{dateTime(c.startedAt)}</time>
                      </span>
                      <span className="admin-ai-conversation-preview">
                        <span className="min-w-0 truncate" title={c.latestQuestion || c.firstQuestion || "Chưa có câu hỏi"}>{c.latestQuestion || c.firstQuestion || "Chưa có câu hỏi"}</span>
                        <span className="admin-ai-message-count">{number(c.messageCount)} tin</span>
                      </span>
                      {c.status && c.status !== "ACTIVE" && <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[c.status] || "bg-gray-100 text-gray-600"}`}>{STATUS_LABELS[c.status] || c.status}</span>}
                    </button>
                  ))
                )}
              </div>

              {/* Pagination */}
              {convPage && convPage.totalPages > 1 && (
                <div className="admin-pagination">
                  <span className="text-xs text-[#7A7369]">Trang {page + 1} / {convPage.totalPages}</span>
                  <div className="flex items-center gap-2">
                  <button type="button" disabled={page <= 0} onClick={() => onPageChange(page - 1)}
                    className="rounded-lg border border-[#D5C9B9] px-3 py-1.5 text-xs font-semibold text-[#607F91] hover:bg-[#E9EEF0] disabled:opacity-40 disabled:cursor-not-allowed">Trang trước</button>
                  <button type="button" disabled={page >= convPage.totalPages - 1} onClick={() => onPageChange(page + 1)}
                    className="rounded-lg border border-[#D5C9B9] px-3 py-1.5 text-xs font-semibold text-[#607F91] hover:bg-[#E9EEF0] disabled:opacity-40 disabled:cursor-not-allowed">Trang sau</button>
                  </div>
                </div>
              )}
            </div>

            {/* Right column — conversation detail */}
            <div className={`admin-ai-conversation-detail flex-1 flex flex-col min-w-0 ${mobileShowDetail ? "flex" : "hidden lg:flex"}`}>
              {!selectedId && (
                <div className="flex-1 flex items-center justify-center text-center p-8">
                  <div>
                    <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#E2DACF] text-[#849CA9] flex items-center justify-center">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    </div>
                    <p className="text-[#7A7369] text-sm">Chọn một hội thoại để xem chi tiết</p>
                  </div>
                </div>
              )}

              {selectedId && <>
                {/* Detail header */}
                <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#D5C9B9]/60">
                  <div className="min-w-0">
                    <h3 className="font-sans text-xl text-[#332E29] truncate">
                      {detail ? (detail.guest ? "Khách" : `Tài khoản: ${detail.userName || "Chưa có tên"}`) : "Hội thoại"}
                    </h3>
                    {detail && <p className="text-xs text-[#7A7369] mt-0.5">{dateTime(detail.startedAt)}</p>}
                  </div>
                  <button type="button" onClick={onCloseConversation}
                    className="shrink-0 rounded-lg border border-[#D5C9B9] px-3 py-1.5 text-xs font-semibold text-[#607F91] hover:bg-[#E9EEF0] lg:hidden">← Quay lại</button>
                  <button type="button" onClick={onCloseConversation}
                    className="admin-ai-close-detail shrink-0 text-sm hidden lg:inline">Đóng</button>
                </div>

                {/* Messages area with own scroll */}
<div className="admin-scroll flex-1 overflow-y-auto min-h-0 space-y-3 pr-3"  aria-label="Chi tiết hội thoại">                  {detailLoading && <p role="status" className="text-sm text-[#7A7369]">Đang tải hội thoại...</p>}
                  {detailError && <div role="alert" className="text-sm text-[#A45F52]">{detailError} <button type="button" onClick={() => onOpenConversation(selectedId)} className="ml-2 underline">Thử lại</button></div>}
                  {detail && (detail.messages?.length ? detail.messages.map((message) => (
                    <div key={message.id} className={`flex ${message.role === "USER" ? "justify-end" : "justify-start"}`}>
                      <article className={`max-w-[85%] rounded-2xl p-4 ${message.role === "USER"
                        ? "bg-[#849CA9]/15 text-[#332E29] rounded-br-md"
                        : "bg-white border border-[#D5C9B9]/50 text-[#332E29] rounded-bl-md"}`}>
                        <div className="flex justify-between gap-2 text-[10px] text-[#7A7369] mb-1.5">
                          <strong className="uppercase tracking-wide">{message.role === "USER" ? (detail.guest ? "Khách" : `Tài khoản: ${detail.userName || "Chưa có tên"}`) : "Trợ lý AI"}</strong>
                          <time>{dateTime(message.createdAt)}</time>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{message.content}</p>
                        {!!message.recommendedProducts?.length && (
                          <div className="mt-3 pt-2 border-t border-[#D5C9B9]/40 space-y-1.5">
                            <p className="text-[10px] font-bold uppercase text-[#7A7369] tracking-wider">Sản phẩm đã gợi ý</p>
                            <div className="flex flex-wrap gap-1.5">
                              {message.recommendedProducts.map((product, index) => (
                                <Link key={`${product.id}-${index}`} to={`/product/${product.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#849CA9]/40 bg-[#F8F5F0] px-2.5 py-1 text-xs text-[#607F91] hover:bg-[#E9EEF0] transition-colors">
                                  {product.name}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                      </article>
                    </div>
                  )) : <p className="text-sm text-[#7A7369]">Hội thoại chưa có tin nhắn.</p>)}
                </div>
              </>}
            </div>

          </div>
        </section>
      )}
    </div>
  );
}
