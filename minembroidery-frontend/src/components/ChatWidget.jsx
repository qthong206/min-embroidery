import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import ChatProductCard from "./ChatProductCard";
import { useAuth } from "../contexts/AuthContext";
import { chatApi } from "../services/chatApi";
import { chatErrorMessage } from "../services/chatErrors";

const greetingKey = "min-chat-greeting-seen";

const suggestions = ["Gợi ý quà dưới 300.000đ", "Tìm tranh thêu", "Tôi cần quà sinh nhật"];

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
  const { pathname } = useLocation();
  const greetingPage = pathname === "/" || /^\/product\/[^/]+$/.test(pathname);
  const [greetingSeen, setGreetingSeen] = useState(() => sessionStorage.getItem(greetingKey) === "1");
  const [showGreeting, setShowGreeting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const panelRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversation, setConversation] = useState(() => readSession(storageKey));
  const [historyLoading, setHistoryLoading] = useState(() => Boolean(readSession(storageKey)?.id));
  const [historyRetry, setHistoryRetry] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [failedMessage, setFailedMessage] = useState(null);
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const composing = useRef(false);
  const openChat = () => {
    sessionStorage.setItem(greetingKey, "1");
    setGreetingSeen(true);
    setShowGreeting(false);
    setOpen(true);
  };
  const closeChat = useCallback(() => {
    setOpen(false);
    setConfirmReset(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!greetingPage || open || greetingSeen) return;
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(greetingKey, "1");
      setGreetingSeen(true);
      setShowGreeting(true);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [greetingPage, open, greetingSeen]);

  useEffect(() => () => setShowGreeting(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onEscape = (event) => {
      if (event.key === "Escape") { event.preventDefault(); closeChat(); }
      if (event.key !== "Tab" || !window.matchMedia("(max-width: 767px)").matches) return;
      const focusable = [...panelRef.current.querySelectorAll('button:not(:disabled), a[href], textarea:not(:disabled), [tabindex="0"]')]
        .filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault(); first?.focus();
      }
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [open, closeChat]);

  useEffect(() => {
    if (!open) return;
    const media = window.matchMedia("(max-width: 767px)");
    const viewport = window.visualViewport;
    const panel = panelRef.current;
    let restoreOverflow = null;
    const syncViewport = () => {
      if (media.matches) {
        if (!restoreOverflow) {
          const value = document.body.style.getPropertyValue("overflow");
          const priority = document.body.style.getPropertyPriority("overflow");
          restoreOverflow = () => value ? document.body.style.setProperty("overflow", value, priority) : document.body.style.removeProperty("overflow");
          document.body.style.setProperty("overflow", "hidden");
        }
        panel.setAttribute("aria-modal", "true");
        if (viewport) {
          panel.style.setProperty("--chat-viewport-height", `${viewport.height}px`);
          panel.style.setProperty("--chat-viewport-top", `${viewport.offsetTop}px`);
        }
      } else {
        restoreOverflow?.();
        restoreOverflow = null;
        panel.removeAttribute("aria-modal");
        panel.style.removeProperty("--chat-viewport-height");
        panel.style.removeProperty("--chat-viewport-top");
      }
    };
    syncViewport();
    media.addEventListener("change", syncViewport);
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    return () => {
      restoreOverflow?.();
      media.removeEventListener("change", syncViewport);
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
    };
  }, [open]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!open || !input) return;
    const resizeInput = () => {
      const style = window.getComputedStyle(input);
      const maxHeight = Number.parseFloat(style.lineHeight) * 4
        + Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom)
        + Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth);
      input.style.height = "auto";
      input.style.height = `${Math.min(input.scrollHeight + Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth), maxHeight)}px`;
    };
    resizeInput();
    window.addEventListener("resize", resizeInput);
    return () => window.removeEventListener("resize", resizeInput);
  }, [draft, open]);
  const sending = useRef(false);
  const pendingId = useRef(0);
  const cardsByMessage = useRef(readCards(storageKey));
  const end = useRef(null);

  useEffect(() => {
    if (!historyLoading || !conversation?.id) return;
    let active = true;
    chatApi.history(conversation.id, conversation.token).then((history) => {
      if (active) {
        setError((current) => current?.kind === "history" ? null : current);
        setMessages(history.map((message) => ({
        ...message, recommendedProducts: cardsByMessage.current[String(message.id)] || [],
      })));
      }
    }).catch((failure) => { if (active) setError({ kind: "history", message: chatErrorMessage(failure) }); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [conversation?.id, conversation?.token, historyLoading, historyRetry]);

  useEffect(() => { if (open) end.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }); }, [messages, loading, open]);

  async function send(value = draft, { preserveDraft = false } = {}) {
    const text = value.trim();
    if (loading || historyLoading || sending.current) return;
    if (!text || value.length > 500) return;
    sending.current = true;
    const optimisticId = `pending-${++pendingId.current}`;
    setMessages((current) => [...current, { id: optimisticId, role: "USER", content: text }]);
    setLoading(true);
    setError(null);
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
      setFailedMessage(null);
      if (!preserveDraft) setDraft((current) => current === value ? "" : current);
    } catch (failure) {
      setMessages((current) => current.filter((message) => message.id !== optimisticId));
      setFailedMessage(text);
      setError({ kind: "send", message: chatErrorMessage(failure) });
    } finally {
      sending.current = false;
      setLoading(false);
    }
  }

  function resetConversation() {
    if (sending.current || historyLoading) return;
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(`${storageKey}-cards`);
    cardsByMessage.current = {};
    setConversation(null);
    setMessages([]);
    setDraft("");
    setError(null);
    setFailedMessage(null);
    setConfirmReset(false);
    inputRef.current?.focus();
  }

  return (
    <div className="chat-widget fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
      {!open && greetingPage && showGreeting && <div className="chat-greeting">
        <button type="button" onClick={openChat}>Bạn cần chọn quà? Hỏi trợ lý nhé.</button>
        <button type="button" aria-label="Ẩn lời chào trợ lý" onClick={() => setShowGreeting(false)} className="chat-greeting-dismiss">×</button>
      </div>}
      {open && <section ref={panelRef} role="dialog" aria-label="Trợ lý MIN EMBROIDERY" className="chat-panel">
        <header className="chat-panel-header">
          <span className="chat-avatar" aria-hidden="true">M</span>
          <div className="chat-heading"><p className="font-serif text-lg text-[#332E29]">Trợ lý MIN EMBROIDERY</p><p>Trợ lý AI · Tư vấn sản phẩm và mua hàng</p></div>
          <button type="button" onClick={() => setConfirmReset(true)} disabled={loading || historyLoading} aria-label="Làm mới cuộc trò chuyện" className="chat-panel-action">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" /></svg>
          </button>
          <button type="button" onClick={closeChat} aria-label="Đóng trò chuyện" className="chat-panel-action">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m5 5 14 14M19 5 5 19" /></svg>
          </button>
        </header>
        {confirmReset && <div className="chat-reset-confirm" role="group" aria-label="Xác nhận bắt đầu cuộc trò chuyện mới">
          <p className="font-semibold">Bắt đầu cuộc trò chuyện mới?</p>
          <p>Cuộc trò chuyện hiện tại sẽ được lưu lại trong hệ thống.</p>
          <div><button type="button" onClick={() => { setConfirmReset(false); inputRef.current?.focus(); }}>Hủy</button><button type="button" disabled={loading || historyLoading} onClick={resetConversation}>Bắt đầu mới</button></div>
        </div>}
        <div className="chat-message-log space-y-4" role="log" aria-live="polite">
          {historyLoading && <p className="text-sm text-[#7A7369]">Đang tải hội thoại…</p>}
          {!historyLoading && messages.length === 0 && <div className="rounded-3xl border border-[#D5C9B9] bg-white/65 p-4 text-sm leading-6 text-[#5C554B]">
            Xin chào! Mình có thể giúp bạn tìm tranh thêu, quà tặng hoặc sản phẩm phù hợp.
            <div className="mt-4 flex flex-wrap gap-2">{suggestions.map((item) => <button key={item} type="button" disabled={loading} onClick={() => send(item)} className="rounded-full border border-[#849CA9]/50 px-3 py-2 text-xs text-[#5C7280] hover:bg-[#E2DACF]">{item}</button>)}</div>
          </div>}
          {messages.map((item) => <div key={item.id} className="space-y-3">
            <p className={`max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 ${item.role === "USER" ? "ml-auto bg-[#849CA9] text-white" : "border border-[#D5C9B9] bg-white/75 text-[#332E29]"}`}>{item.content}</p>
            {item.role === "ASSISTANT" && item.recommendedProducts?.length > 0 && <div className="grid grid-cols-2 gap-2" aria-label="Sản phẩm được gợi ý">{item.recommendedProducts.slice(0, 4).map((product) => <ChatProductCard key={product.id} product={product} onNavigate={closeChat} />)}</div>}
          </div>)}
          {loading && <p className="text-sm text-[#7A7369]">Trợ lý đang trả lời…</p>}
          {error && <div role="alert" className="rounded-2xl border border-[#D48A7A]/50 p-3 text-sm text-[#7A7369]">{error.message}<button type="button" disabled={loading || historyLoading} onClick={() => {
            if (error.kind === "send" && failedMessage) send(failedMessage, { preserveDraft: true });
            else if (error.kind === "history" && conversation?.id) { setError(null); setHistoryLoading(true); setHistoryRetry((value) => value + 1); }
          }} className="ml-2 font-semibold text-[#849CA9] underline">Thử lại</button></div>}
          <div ref={end} />
        </div>
        <div className="chat-composer border-t border-[#D5C9B9] bg-[#F3EFEB] p-3">
          <form onSubmit={(event) => { event.preventDefault(); send(); }} className="flex items-end gap-2">
            <textarea ref={inputRef} rows={1} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500}
              onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !event.nativeEvent.isComposing && !composing.current && event.keyCode !== 229) {
                  event.preventDefault(); send();
                }
              }} placeholder="Nhập câu hỏi của bạn…" aria-label="Tin nhắn" aria-describedby={draft.length >= 450 ? "chat-character-count chat-ai-note" : "chat-ai-note"}
              className="chat-input min-w-0 flex-1 rounded-2xl border border-[#D5C9B9] bg-white px-4 py-2 text-sm text-[#332E29]" />
            <button type="submit" disabled={loading || historyLoading || !draft.trim()} aria-label="Gửi tin nhắn" className="chat-send rounded-full px-4 py-2 text-white">Gửi</button>
          </form>
          {draft.length >= 450 && <p id="chat-character-count" className="mt-1 text-right text-xs text-[#62564A]">{draft.length}/500</p>}
          <p id="chat-ai-note" className="mt-2 text-xs leading-5 text-[#6F675D]">Trợ lý AI có thể nhầm lẫn, vui lòng kiểm tra lại thông tin.</p>
        </div>
      </section>}
      <button ref={triggerRef} type="button" onClick={() => open ? closeChat() : openChat()} aria-label={open ? "Đóng trò chuyện" : "Mở trợ lý mua hàng"} aria-expanded={open} className={`chat-launcher${open ? " is-open" : ""}`}>
        <span className="chat-launcher-label">Tư vấn quà</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L3 20l1.4-5A8 8 0 1 1 20 11.5Z" /><path d="M8 11h8M8 14h5" /></svg>
      </button>
    </div>
  );
}
