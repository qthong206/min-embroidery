import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createChatService } from "../src/services/createChatService.js";
import { ChatResponseError, chatErrorMessage } from "../src/services/chatErrors.js";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");
const validReply = () => ({ conversationId: 7, sessionToken: "opaque", assistantMessage: {
  id: 9, role: "ASSISTANT", content: "Mình có thể giúp bạn tìm quà.", createdAt: "2026-12-10T10:00:00",
}, recommendedProducts: [] });

test("chat service sends to backend with conversation and longer chat timeout", async () => {
  let request;
  const service = createChatService({ post: async (...args) => { request = args; return { data: validReply() }; } });
  assert.deepEqual(await service.send("Tìm quà", 7, "opaque"), validReply());
  assert.deepEqual(request, ["/chat/messages", { message: "Tìm quà", conversationId: 7, sessionToken: "opaque" },
    { timeout: 35000, skipSessionHandling: true }]);
});

test("history uses opaque guest token and rejects malformed data", async () => {
  let request;
  let data = [];
  const service = createChatService({ get: async (...args) => { request = args; return { data }; } });
  assert.deepEqual(await service.history(3, "opaque"), []);
  assert.deepEqual(request, ["/chat/conversations/3/messages", { headers: { "X-Chat-Session": "opaque" }, skipSessionHandling: true }]);
  data = null;
  await assert.rejects(service.history(3, "opaque"), ChatResponseError);
  data = [null];
  await assert.rejects(service.history(3, "opaque"), ChatResponseError);
});

test("chat service preserves API errors for retry", async () => {
  const failure = new Error("network");
  const service = createChatService({ post: async () => { throw failure; } });
  await assert.rejects(service.send("Tìm tranh"), failure);
});

test("widget offers open close, welcome, loading, error and retry states", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /aria-expanded={open}/);
  assert.match(widget, /Xin chào! Mình có thể giúp bạn/);
  assert.match(widget, /Trợ lý đang trả lời/);
  assert.match(widget, /Thử lại/);
  assert.match(widget, /sending\.current/);
  const css = await source("../src/index.css");
  assert.match(css, /min-height: min\(420px, calc\(100dvh - 6rem\)\)/);
  assert.match(css, /max-height: min\(560px, calc\(100dvh - 6rem\)\)/);
  assert.match(css, /\.chat-message-log \{[^}]*min-height: 0;[^}]*overflow-y: auto/);
});

test("product mini cards use only backend DTO and navigate to real details", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /reply\.recommendedProducts/);
  const card = await source("../src/components/ChatProductCard.jsx");
  assert.match(card, /to={`\/product\/\$\{product\.id\}`}/);
  assert.match(card, /product\.mainImage/);
  assert.match(card, /product\.price/);
  assert.match(card, /onClick=\{onNavigate\}/);
  assert.match(card, /product\.stock != null && product\.stock <= 0/);
  assert.match(widget, /<ChatProductCard key=\{product.id\} product=\{product\} onNavigate=\{closeChat\}/);
  assert.match(widget, /setOpen\(false\)/);
});

test("outgoing message is visible before the API reply and draft survives failures", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.ok(widget.indexOf("setMessages((current) => [...current, { id: optimisticId")
    < widget.indexOf("await chatApi.send(text"));
  assert.match(widget, /current\.filter\(\(message\) => message\.id !== optimisticId\)/);
  assert.match(widget, /setDraft\(\(current\) => current === value \? "" : current\)/);
  assert.doesNotMatch(widget.slice(widget.indexOf("} catch (failure)"), widget.indexOf("} finally")), /setDraft/);
  assert.match(widget, /maxLength=\{500\}/);
});

test("chat errors give friendly messages for invalid input and rate limits", () => {
  assert.match(chatErrorMessage({ response: { status: 400, data: { code: "CHAT_MESSAGE_INVALID" } } }), /500 ký tự/);
  assert.match(chatErrorMessage({ response: { status: 400 } }), /chưa hợp lệ/);
  assert.match(chatErrorMessage({ response: { status: 429 } }), /quá nhanh/);
  assert.match(chatErrorMessage({ response: { status: 400, data: { code: "CHAT_SENSITIVE_CONTENT" } } }), /thông tin cá nhân/);
});

test("product suggestions remain attached to each assistant turn and hydrate after reload", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /recommendedProducts: cards \}\]/);
  assert.match(widget, /item\.recommendedProducts\.slice\(0, 4\)\.map\(\(product\)/);
  assert.match(widget, /cardsByMessage\.current\[String\(message\.id\)\]/);
  assert.match(widget, /sessionStorage\.setItem\(`\$\{storageKey\}-cards`/);
  assert.doesNotMatch(widget, /setSuggested/);
});

test("chatbot is isolated to storefront and never calls OpenAI from frontend", async () => {
  const layout = await source("../src/components/StorefrontLayout.jsx");
  const api = await source("../src/services/chatApi.js");
  assert.match(layout, /<ChatWidget \/>/);
  assert.doesNotMatch(api, /api\.openai\.com|OPENAI_API_KEY/);
});


test("HTTP 200 empty or malformed chat replies are controlled errors without automatic retry", async () => {
  const bad = [null, {}, [], { ...validReply(), conversationId: null },
    { ...validReply(), assistantMessage: null }, { ...validReply(), assistantMessage: { content: "  " } },
    { ...validReply(), assistantMessage: { content: 1 } }, { ...validReply(), recommendedProducts: {} }];
  for (const data of bad) {
    let calls = 0;
    const service = createChatService({ post: async () => { calls++; return { data }; } });
    await assert.rejects(service.send("Tìm quà"), (error) => {
      assert.ok(error instanceof ChatResponseError);
      assert.equal(chatErrorMessage(error), "Trợ lý chưa trả lời được. Vui lòng thử lại.");
      return true;
    });
    assert.equal(calls, 1);
  }
});

test("chat replies default missing products and omit cards without an ID", async () => {
  const missing = validReply(); delete missing.recommendedProducts;
  let data = missing;
  const service = createChatService({ post: async () => ({ data }) });
  assert.deepEqual((await service.send("Tìm quà")).recommendedProducts, []);
  const product = { id: 45, name: "Tranh thêu", price: 210000 };
  data = { ...validReply(), recommendedProducts: [null, {}, { id: null }, { id: "" }, product] };
  assert.deepEqual((await service.send("Tìm tranh")).recommendedProducts, [product]);
});

test("chip send failures remember the exact failed text and retry independently of an empty draft", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /onClick=\{\(\) => send\(item\)\}/);
  assert.match(widget, /setFailedMessage\(text\)/);
  const retry = widget.slice(widget.indexOf('{error && <div role="alert"'), widget.indexOf('<div ref={end}'));
  assert.match(retry, /error\.kind === "send" && failedMessage/);
  assert.match(retry, /send\(failedMessage, \{ preserveDraft: true \}\)/);
  assert.doesNotMatch(retry, /send\(draft\)/);
  assert.match(widget, /if \(!preserveDraft\) setDraft/);
  assert.match(widget, /setFailedMessage\(null\)/);
  assert.match(widget, /loading \|\| historyLoading \|\| sending\.current/);
});

test("history retry reloads history rather than sending a new chat message", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /kind: "history", message: chatErrorMessage\(failure\)/);
  assert.match(widget, /error\.kind === "history" && conversation\?\.id/);
  assert.match(widget, /setHistoryLoading\(true\); setHistoryRetry/);
});

test("chat Enter submits only outside composition and Shift Enter keeps a newline", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /<textarea ref=\{inputRef\} rows=\{1\}/);
  assert.match(widget, /event\.key === "Enter" && !event\.shiftKey/);
  assert.match(widget, /!event\.isComposing && !event\.nativeEvent\.isComposing && !composing\.current/);
  assert.match(widget, /event\.keyCode !== 229/);
  assert.match(widget, /onCompositionStart=.*composing\.current = true/);
  assert.match(widget, /onCompositionEnd=.*composing\.current = false/);
  assert.match(widget, /event\.preventDefault\(\); send\(\)/);
  assert.match(widget, /const text = value\.trim\(\)/);
  assert.match(widget, /if \(!text \|\| value\.length > 500\) return/);
  assert.match(widget, /maxLength=\{500\}/);
  assert.match(widget, /disabled=\{loading \|\| historyLoading \|\| !draft\.trim\(\)\}/);
  assert.match(widget, /draft\.length >= 450/);
  assert.match(widget, /Number\.parseFloat\(style\.lineHeight\) \* 4/);
});

test("chat keeps its dialog label, Escape and explicit focus return", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /role="dialog" aria-label="Trợ lý MIN EMBROIDERY"/);
  assert.doesNotMatch(widget, /aria-modal="true"/);
  assert.match(widget, /inputRef\.current\?\.focus\(\)/);
  assert.match(widget, /event\.key === "Escape".*closeChat\(\)/);
  assert.match(widget, /setOpen\(false\);[\s\S]*triggerRef\.current\?\.focus\(\)/);
  assert.match(widget, /role="log" aria-live="polite"/);
  assert.match(widget, /role="alert"/);
  assert.match(widget, /Trợ lý AI có thể nhầm lẫn, vui lòng kiểm tra lại thông tin\./);
});


test("new conversation clears only this chat session and cards without server calls", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  const reset = widget.slice(widget.indexOf("  function resetConversation()"), widget.indexOf('  return (\n    <div className="chat-widget'));
  assert.match(reset, /if \(sending.current \|\| historyLoading\) return/);
  assert.match(reset, /sessionStorage.removeItem\(storageKey\)/);
  assert.match(reset, /sessionStorage.removeItem\(`\$\{storageKey\}-cards`\)/);
  assert.equal((reset.match(/sessionStorage.removeItem/g) || []).length, 2);
  assert.doesNotMatch(reset, /sessionStorage.clear|chatApi\./);
  assert.match(reset, /cardsByMessage.current = \{\}/);
  assert.match(reset, /setConversation\(null\)/);
  assert.match(reset, /setMessages\(\[\]\)/);
  assert.match(reset, /setFailedMessage\(null\)/);
  assert.match(widget, /confirmReset &&/);
  assert.match(widget, /Cuộc trò chuyện hiện tại sẽ được lưu lại trong hệ thống/);
  assert.match(widget, /onClick=\{resetConversation\}/);
});

test("greeting appears once per tab only on eligible pages and opening suppresses it", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /const greetingKey = "min-chat-greeting-seen"/);
  assert.match(widget, /sessionStorage.getItem\(greetingKey\) === "1"/);
  assert.match(widget, /if \(!greetingPage \|\| open \|\| greetingSeen\) return/);
  assert.match(widget, /pathname === "\/"/);
  assert.match(widget, /}, 6000\)/);
  const opening = widget.slice(widget.indexOf("  const openChat"), widget.indexOf("  const closeChat"));
  assert.match(opening, /sessionStorage.setItem\(greetingKey, "1"\)/);
  assert.match(opening, /setShowGreeting\(false\)/);
  assert.match(widget, /window.clearTimeout\(timer\)/);
  assert.match(widget, /Bạn cần chọn quà\? Hỏi trợ lý nhé/);
});

test("mobile sheet restores body overflow and viewport listeners on close or unmount", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  const css = await source("../src/index.css");
  assert.match(widget, /const viewport = window.visualViewport/);
  assert.match(widget, /getPropertyValue\("overflow"\)/);
  assert.match(widget, /getPropertyPriority\("overflow"\)/);
  assert.match(widget, /setProperty\("overflow", value, priority\)/);
  assert.match(widget, /setProperty\("overflow", "hidden"\)/);
  assert.match(widget, /return \(\) => \{\s*restoreOverflow\?\.\(\)/);
  for (const event of ["resize", "scroll"]) {
    assert.ok(widget.includes(`viewport?.addEventListener("${event}", syncViewport)`));
    assert.ok(widget.includes(`viewport?.removeEventListener("${event}", syncViewport)`));
  }
  assert.match(css, /height: var\(--chat-viewport-height, 100dvh\)/);
  assert.match(css, /safe-area-inset-top/);
  assert.match(css, /safe-area-inset-bottom/);
});

test("focus trap only wraps mobile sheet and leaves desktop nonmodal", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /event.key !== "Tab" \|\| !window.matchMedia\("\(max-width: 767px\)"\).matches/);
  assert.match(widget, /event.shiftKey && \(document.activeElement === first/);
  assert.match(widget, /!event.shiftKey && \(document.activeElement === last/);
  assert.match(widget, /last\?\.focus\(\)/);
  assert.match(widget, /first\?\.focus\(\)/);
  assert.match(widget, /panel.setAttribute\("aria-modal", "true"\)/);
  assert.match(widget, /panel.removeAttribute\("aria-modal"\)/);
});
