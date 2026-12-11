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

test("Admin AI service reads and updates chatbot settings", async () => {
  const calls = [];
  const api = {
    get: async (path) => { calls.push(["GET", path]); return { data: { enabled: true } }; },
    put: async (path, body) => { calls.push(["PUT", path, body]); return { data: body }; },
  };
  const service = createAdminAiMonitoringService(api);
  assert.deepEqual(await service.getSettings(), { enabled: true });
  assert.deepEqual(await service.updateSettings({ enabled: false }), { enabled: false });
  assert.deepEqual(calls, [["GET", "/admin/ai/settings"], ["PUT", "/admin/ai/settings", { enabled: false }]]);
});

test("searchConversations sends page, size and search params", async () => {
  const calls = [];
  const api = { get: async (path) => { calls.push(path); return { data: { content: [] } }; } };
  const service = createAdminAiMonitoringService(api);
  await service.searchConversations({ page: 2, size: 10, search: "tranh" });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/admin\/ai\/conversations\?/);
  assert.match(calls[0], /page=2/);
  assert.match(calls[0], /size=10/);
  assert.match(calls[0], /search=tranh/);
  // Without search
  await service.searchConversations({ page: 0, size: 5 });
  assert.doesNotMatch(calls[1], /search=/);
});

test("Admin navigation exposes one implemented monitoring page", () => {
  const item = ADMIN_NAV_ITEMS.find((entry) => entry.path === "/admin/ai");
  assert.equal(item?.label, "AI & Trợ lý");
  assert.equal(item?.implemented, true);
  assert.equal(ADMIN_NAV_ITEMS.some((entry) => entry.path === "/admin/chatbot"), false);
});

test("Admin AI view renders two-column layout with search, pagination and chat bubbles", async () => {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { AdminAiMonitoringView } = await vite.ssrLoadModule("/src/pages/admin/AdminAiMonitoring.jsx");
    const noop = () => {};
    const render = (props, path = "/admin/ai") => renderToString(React.createElement(MemoryRouter, { initialEntries: [path] },
      React.createElement(AdminAiMonitoringView, {
        onRetryOverview: noop, onOpenConversation: noop, onCloseConversation: noop,
        onSearchInput: noop, onPageChange: noop, onRetryConversations: noop, ...props,
      })));

    // Loading state
    assert.match(render({ loading: true }), /Đang tải dữ liệu theo dõi/);

    // Error state
    assert.match(render({ error: "Không thể kết nối" }), /Thử lại/);

    // Empty conversation list
    const emptyConv = render({
      loading: false,
      overview: { topSuggestedProducts: [], topViewedProducts: [], topViewedCategories: [] },
      convPage: { content: [], totalPages: 0, totalElements: 0 },
      convLoading: false,
    }, "/admin/ai?tab=conversations");
    assert.match(emptyConv, /Chưa có hội thoại nào/);
    assert.match(emptyConv, /Chọn một hội thoại để xem/);

    // Populated with selected conversation — chat bubbles
    const populated = render({
      loading: false, selectedId: 5, page: 0, searchInput: "",
      overview: {
        conversationCount: 1, registeredConversationCount: 1, guestConversationCount: 0,
        userMessageCount: 1, suggestedProductCount: 1, productViewCount: 1, totalTokensUsed: 1234,
        topSuggestedProducts: [{ id: 7, name: "Thiệp hoa", count: 1 }],
        topViewedProducts: [{ id: 7, name: "Thiệp hoa", count: 1 }],
        topViewedCategories: [{ id: 2, name: "Thiệp", count: 1 }],
      },
      convPage: {
        content: [{ id: 5, userName: "Khách", guest: true, messageCount: 2, latestQuestion: "Tìm thiệp", status: "ACTIVE", startedAt: "2026-01-01T00:00:00" }],
        totalPages: 1, totalElements: 1,
      },
      convLoading: false,
      detail: { userName: "Khách", guest: true, startedAt: "2026-01-01T00:00:00", messages: [
        { id: 1, role: "USER", content: "Tìm thiệp", recommendedProducts: [] },
        { id: 2, role: "ASSISTANT", content: "Mời xem", recommendedProducts: [{ id: 7, name: "Thiệp hoa" }] },
      ] },
    }, "/admin/ai?tab=conversations");
    // The default status is intentionally hidden; non-default status stays visible.
    assert.doesNotMatch(populated, /Đang mở/);
    const closed = render({ convPage: { content: [{ id: 6, status: "CLOSED" }], totalPages: 1 } }, "/admin/ai?tab=conversations");
    assert.match(closed, /Đã đóng/);
    // Overview metrics remain available in their own tab.
    const metrics = render({ overview: { conversationCount: 1, registeredConversationCount: 1, guestConversationCount: 0, userMessageCount: 1, suggestedProductCount: 1, productViewCount: 1, totalTokensUsed: 1234 } });
    assert.match(metrics, /Tổng token đã dùng/);
    assert.match(metrics, /1[.,]234/);
    assert.match(metrics, /1 có đăng nhập · 0 khách/);
    assert.match(metrics, /Lượt xem sản phẩm: 1/);
    // Chat detail renders
    assert.match(populated, /Khách<\/strong>/);
    assert.match(populated, /Trợ lý AI/);
    assert.match(populated, /Sản phẩm đã gợi ý/);
    assert.match(populated, /product\/7/);
    // USER messages aligned right (justify-end)
    assert.match(populated, /justify-end/);
    // ASSISTANT messages aligned left (justify-start)
    assert.match(populated, /justify-start/);
    // No SYSTEM messages leak through
    assert.doesNotMatch(populated, /OFFERED_PRODUCT/);
    // Search input exists
    assert.match(populated, /Tìm theo tên hoặc nội dung/);
  } finally {
    await vite.close();
  }
});
