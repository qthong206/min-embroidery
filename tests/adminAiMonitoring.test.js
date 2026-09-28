import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { createAdminAiMonitoringService } from "../src/services/createAdminAiMonitoringService.js";
import { ADMIN_NAV_ITEMS } from "../src/services/adminNavConfig.js";

test("Admin AI service uses read-only endpoints and validates conversation ID", async () => {
  const calls = [];
  const api = { get: async (path) => { calls.push(path); return { data: { path } }; } };
  const service = createAdminAiMonitoringService(api);
  assert.deepEqual(await service.getOverview(), { path: "/admin/ai/overview" });
  assert.deepEqual(await service.getConversation(12), { path: "/admin/ai/conversations/12" });
  await assert.rejects(service.getConversation("../other"), /Invalid conversation ID/);
  assert.deepEqual(calls, ["/admin/ai/overview", "/admin/ai/conversations/12"]);
});

test("Admin navigation exposes one implemented monitoring page", () => {
  const item = ADMIN_NAV_ITEMS.find((entry) => entry.path === "/admin/ai");
  assert.equal(item?.label, "AI & Trợ lý");
  assert.equal(item?.implemented, true);
  assert.equal(ADMIN_NAV_ITEMS.some((entry) => entry.path === "/admin/chatbot"), false);
});

test("Admin AI view renders summary, list, detail, empty, loading and errors", async () => {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { AdminAiMonitoringView } = await vite.ssrLoadModule("/src/pages/admin/AdminAiMonitoring.jsx");
    const render = (props) => renderToString(React.createElement(MemoryRouter, null,
      React.createElement(AdminAiMonitoringView, { onRetryOverview() {}, onOpenConversation() {}, onCloseConversation() {}, ...props })));
    assert.match(render({ loading: true }), /Đang tải dữ liệu theo dõi/);
    assert.match(render({ error: "Không thể kết nối" }), /Thử lại/);
    const empty = render({ loading: false, overview: { recentConversations: [], topSuggestedProducts: [], topViewedProducts: [], topViewedCategories: [] } });
    assert.match(empty, /Chưa có cuộc hội thoại nào/);
    assert.match(empty, /Chưa có dữ liệu/);
    const populated = render({ loading: false, selectedId: 5, overview: {
      conversationCount: 1, registeredConversationCount: 1, guestConversationCount: 0,
      userMessageCount: 1, suggestedProductCount: 1, productViewCount: 1,
      topSuggestedProducts: [{ id: 7, name: "Thiệp hoa", count: 1 }],
      topViewedProducts: [{ id: 7, name: "Thiệp hoa", count: 1 }],
      topViewedCategories: [{ id: 2, name: "Thiệp", count: 1 }],
      recentConversations: [{ id: 5, userName: "Khách", messageCount: 2, latestQuestion: "Tìm thiệp" }],
    }, detail: { messages: [
      { id: 1, role: "USER", content: "Tìm thiệp", recommendedProducts: [] },
      { id: 2, role: "ASSISTANT", content: "Mời xem", recommendedProducts: [{ id: 7, name: "Thiệp hoa" }] },
    ] } });
    assert.match(populated, /Hội thoại gần đây/);
    assert.match(populated, /Chi tiết hội thoại/);
    assert.match(populated, /Sản phẩm đã gợi ý/);
    assert.match(populated, /product\/7/);
    assert.doesNotMatch(populated, /OFFERED_PRODUCT/);
  } finally {
    await vite.close();
  }
});
