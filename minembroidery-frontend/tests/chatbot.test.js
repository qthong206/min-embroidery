import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createChatService } from "../src/services/createChatService.js";
import { chatErrorMessage } from "../src/services/chatErrors.js";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("chat service sends to backend with conversation and longer chat timeout", async () => {
  let request;
  const service = createChatService({ post: async (...args) => { request = args; return { data: { conversationId: 7 } }; } });
  assert.deepEqual(await service.send("Tìm quà", 7, "opaque"), { conversationId: 7 });
  assert.deepEqual(request, ["/chat/messages", { message: "Tìm quà", conversationId: 7, sessionToken: "opaque" },
    { timeout: 35000, skipSessionHandling: true }]);
});

test("history uses opaque guest token and keeps malformed list empty", async () => {
  let request;
  const service = createChatService({ get: async (...args) => { request = args; return { data: null }; } });
  assert.deepEqual(await service.history(3, "opaque"), []);
  assert.deepEqual(request, ["/chat/conversations/3/messages", { headers: { "X-Chat-Session": "opaque" }, skipSessionHandling: true }]);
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
  assert.match(widget, /calc\(100dvh-6rem\)/);
});

test("product mini cards use only backend DTO and navigate to real details", async () => {
  const widget = await source("../src/components/ChatWidget.jsx");
  assert.match(widget, /reply\.recommendedProducts/);
  assert.match(widget, /to={`\/product\/\$\{product\.id\}`}/);
  assert.match(widget, /product\.mainImage/);
  assert.match(widget, /product\.price/);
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
  assert.match(widget, /item\.recommendedProducts\.map\(\(product\)/);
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
