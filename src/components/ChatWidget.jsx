import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { chatApi } from "../services/chatApi";

const suggestions = ["Gợi ý quà dưới 300.000đ", "Tìm tranh thêu", "Tôi cần quà sinh nhật"];
const unavailable = "Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.";

function sessionKey(user) { return `min-chat-${user?.id ?? "guest"}`; }

export default function ChatWidget() {
  const { user } = useAuth();
  const key = sessionKey(user);
  return <ChatWidgetSession key={key} storageKey={key} />;
}

function readSession(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || "null"); }
  catch { sessionStorage.removeItem(key); return null; }
}

function readCards(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`${key}-cards`) || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}

function ChatWidgetSession({ storageKey }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversation, setConversation] = useState(() => readSession(storageKey));
  const [historyLoading, setHistoryLoading] = useState(() => Boolean(readSession(storageKey)?.id));
  const [historyRetry, setHistoryRetry] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const sending = useRef(false);
  const pendingId = useRef(0);
  const cardsByMessage = useRef(readCards(storageKey));
  const end = useRef(null);

  useEffect(() => {
    if (!historyLoading || !conversation?.id) return;
    let active = true;
    chatApi.history(conversation.id, conversation.token).then((history) => {
      if (active) setMessages(history.map((message) => ({
        ...message, recommendedProducts: cardsByMessage.current[String(message.id)] || [],
      })));
    }).catch(() => { if (active) setError(unavailable); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [conversation?.id, conversation?.token, historyLoading, historyRetry]);

  useEffect(() => { if (open) end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading, open]);

  async function send(value = draft) {
    const text = value.trim();
    if (!text || loading || historyLoading || sending.current || text.length > 1000) return;
    sending.current = true;
    const optimisticId = `pending-${++pendingId.current}`;
    setMessages((current) => [...current, { id: optimisticId, role: "USER", content: text }]);
    setLoading(true);
    setError(false);
    setDraft("");
    try {
      const reply = await chatApi.send(text, conversation?.id, conversation?.token);
      const cards = Array.isArray(reply.recommendedProducts) ? reply.recommendedProducts.slice(0, 4) : [];
      const next = { id: reply.conversationId, token: reply.sessionToken || null };
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      setConversation(next);
      if (reply.assistantMessage?.id != null) {
        cardsByMessage.current = Object.fromEntries(Object.entries({
          ...cardsByMessage.current, [reply.assistantMessage.id]: cards,
        }).slice(-40));
        sessionStorage.setItem(`${storageKey}-cards`, JSON.stringify(cardsByMessage.current));
      }
      setMessages((current) => [...current, { ...reply.assistantMessage, recommendedProducts: cards }]);
    } catch (failure) {
      setMessages((current) => current.filter((message) => message.id !== optimisticId));
      setDraft(text);
      const code = failure?.response?.data?.code;
      setError(code === "CHAT_RATE_LIMITED" ? "Bạn gửi tin nhắn quá nhanh. Vui lòng thử lại sau."
        : code === "CHAT_SENSITIVE_CONTENT" ? "Vui lòng không gửi thông tin cá nhân hoặc bảo mật trong chat."
          : unavailable);
    } finally {
      sending.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
      {open && <section aria-label="Trợ lý mua hàng" className="mb-3 flex h-[min(560px,calc(100dvh-6rem))] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-[2rem] border border-[#D5C9B9] bg-[#F3EFEB] shadow-[0_20px_50px_rgba(80,70,60,0.2)]">
        <header className="flex items-center justify-between border-b border-[#D5C9B9] bg-[#E2DACF]/50 px-5 py-4">
          <div><p className="font-serif text-xl text-[#332E29]">Trợ lý MIN EMBROIDERY</p><p className="text-xs text-[#7A7369]">Tư vấn sản phẩm và mua hàng</p></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Đóng trò chuyện" className="rounded-full p-2 text-[#849CA9] hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-[#849CA9]">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m5 5 14 14M19 5 5 19" /></svg>
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5" role="log" aria-live="polite">
          {historyLoading && <p className="text-sm text-[#7A7369]">Đang tải hội thoại…</p>}
          {!historyLoading && messages.length === 0 && <div className="rounded-3xl border border-[#D5C9B9] bg-white/65 p-4 text-sm leading-6 text-[#5C554B]">
            Xin chào! Mình có thể giúp bạn tìm tranh thêu, quà tặng hoặc sản phẩm phù hợp.
            <div className="mt-4 flex flex-wrap gap-2">{suggestions.map((item) => <button key={item} type="button" disabled={loading} onClick={() => send(item)} className="rounded-full border border-[#849CA9]/50 px-3 py-2 text-xs text-[#5C7280] hover:bg-[#E2DACF]">{item}</button>)}</div>
          </div>}
          {messages.map((item) => <div key={item.id} className="space-y-3">
            <p className={`max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 ${item.role === "USER" ? "ml-auto bg-[#849CA9] text-white" : "border border-[#D5C9B9] bg-white/75 text-[#332E29]"}`}>{item.content}</p>
            {item.role === "ASSISTANT" && item.recommendedProducts?.length > 0 && <div className="grid grid-cols-2 gap-2" aria-label="Sản phẩm được gợi ý">{item.recommendedProducts.map((product) => <Link key={product.id} to={`/product/${product.id}`} onClick={() => setOpen(false)} className="overflow-hidden rounded-2xl border border-[#D5C9B9] bg-white/80 focus-visible:outline-2 focus-visible:outline-[#849CA9]">
              {product.mainImage && <img src={product.mainImage} alt={product.name} className="aspect-square w-full object-contain bg-[#EBE7E0]" />}
              <span className="block p-2 text-xs leading-5 text-[#332E29]"><span className="line-clamp-2">{product.name}</span><strong className="mt-1 block text-[#5C7280]">{Number(product.price).toLocaleString("vi-VN")}đ</strong></span>
            </Link>)}</div>}
          </div>)}
          {loading && <p className="text-sm text-[#7A7369]">Trợ lý đang trả lời…</p>}
          {error && <div role="alert" className="rounded-2xl border border-[#D48A7A]/50 p-3 text-sm text-[#7A7369]">{error}<button type="button" disabled={loading} onClick={() => {
            if (draft) send(draft);
            else if (conversation?.id) { setError(false); setHistoryLoading(true); setHistoryRetry((value) => value + 1); }
          }} className="ml-2 font-semibold text-[#849CA9] underline">Thử lại</button></div>}
          <div ref={end} />
        </div>
        <form onSubmit={(event) => { event.preventDefault(); send(); }} className="flex gap-2 border-t border-[#D5C9B9] bg-[#F3EFEB] p-3">
          <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1000} placeholder="Nhập câu hỏi của bạn…" aria-label="Tin nhắn" className="min-w-0 flex-1 rounded-full border border-[#D5C9B9] bg-white px-4 py-2 text-sm outline-none focus:border-[#849CA9]" />
          <button type="submit" disabled={loading || historyLoading || !draft.trim()} aria-label="Gửi tin nhắn" className="rounded-full bg-[#849CA9] px-4 py-2 text-white disabled:opacity-50">Gửi</button>
        </form>
      </section>}
      <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Đóng trò chuyện" : "Mở trợ lý mua hàng"} aria-expanded={open} className="ml-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/70 bg-[#849CA9] text-white shadow-[0_8px_20px_rgba(80,70,60,0.18)] hover:bg-[#70A1B7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#849CA9]">
        <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L3 20l1.4-5A8 8 0 1 1 20 11.5Z" /><path d="M8 11h8M8 14h5" /></svg>
      </button>
    </div>
  );
}
