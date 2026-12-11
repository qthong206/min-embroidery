import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { readFile } from "node:fs/promises";
import { createAdminAiMonitoringService } from "../src/services/createAdminAiMonitoringService.js";

test("recommendation monitoring service defaults to a read-only 30-day top-10 query", async () => {
  const calls = [];
  const data = { days: 30, top: 10, topViewedProducts: [] };
  const service = createAdminAiMonitoringService({ get: async (path) => { calls.push(path); return { data }; } });
  assert.equal(await service.getRecommendationOverview(), data);
  await service.getRecommendationOverview({ days: 7, top: 5 });
  await service.getRecommendationOverview({ days: 365, top: 50 });
  assert.deepEqual(calls, [
    "/admin/ai/recommendations/overview?days=30&top=10",
    "/admin/ai/recommendations/overview?days=7&top=5",
    "/admin/ai/recommendations/overview?days=365&top=50",
  ]);
});

test("invalid recommendation monitoring parameters never call the API", async () => {
  let calls = 0;
  const service = createAdminAiMonitoringService({ get: async () => { calls++; } });
  for (const days of [0, -1, 366, 1.5, "7", NaN]) {
    await assert.rejects(service.getRecommendationOverview({ days }), /không hợp lệ/);
  }
  for (const top of [0, -1, 51, 1.5, "10", NaN]) {
    await assert.rejects(service.getRecommendationOverview({ top }), /không hợp lệ/);
  }
  assert.equal(calls, 0);
});

test("recommendation monitoring service propagates API errors for the retry view", async () => {
  const cause = new Error("Không thể kết nối");
  const service = createAdminAiMonitoringService({ get: async () => { throw cause; } });
  await assert.rejects(service.getRecommendationOverview(), (error) => error === cause);
});

test("recommendation view renders loading retry empty and populated states without chatbot metrics", async () => {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  try {
    const { AdminRecommendationsView } = await vite.ssrLoadModule("/src/pages/admin/AdminRecommendations.jsx");
    const render = (props) => renderToString(React.createElement(MemoryRouter, null,
      React.createElement(AdminRecommendationsView, { days: 30, onDaysChange() {}, onRetry() {}, ...props })));
    assert.match(render({ loading: true }), /Đang tải số liệu gợi ý/);
    const error = render({ loading: false, error: "Không thể kết nối" });
    assert.match(error, /role="alert"/); assert.match(error, /Thử lại/);
    const data = {
      period: { views: 1234, purchases: 2, distinctUsers: 3 },
      allTime: { views: 5000, purchases: 7, distinctUsers: 10 },
      completedOrders: { period: 4, allTime: 12 },
      embeddings: { activeProducts: 12, valid: 9, stale: 2, missing: 1 },
      topViewedProducts: [],
      config: { provider: "gemini", model: "gemini-embedding-001", version: "v1",
        alpha: 0.85, beta: 0.15, halfLifeDays: 30, purchaseMinimumSimilarity: 0.9, viewWeight: 1, purchaseWeight: 3 },
    };
    const empty = render({ data });
    assert.match(empty, /Chưa có lượt xem trong khoảng thời gian này/);
    assert.match(empty, /aria-label="Khoảng thời gian" aria-haspopup="listbox" aria-expanded="false"/);
    for (const days of [7, 30, 90]) {
      assert.match(render({ data, days }), new RegExp(`<span class="truncate">${days} ngày</span>`));
    }
    const filled = render({ data: { ...data, topViewedProducts: [{ id: 7, name: "Thiệp <hoa>", count: 1234 }] } });
    for (const label of ["Vector hợp lệ", "Vector cũ hoặc không hợp lệ", "Chưa có vector", "Cấu hình đang dùng", "gemini-embedding-001", "Chu kỳ giảm một nửa"]) assert.ok(filled.includes(label));
    assert.match(filled, /1[.,]234/); assert.match(filled, /href="\/product\/7"/);
    assert.match(filled, /Thiệp &lt;hoa&gt;/);
    assert.doesNotMatch(filled, /<hoa>|OFFERED_PRODUCT|Tổng token đã dùng/);
    assert.match(filled, /không phải số lần hiển thị gợi ý/);
    assert.match(filled, /<section aria-label="Trong 30 ngày">(?:(?!<\/section>)[\s\S])*Bản ghi mua hàng(?:(?!<\/section>)[\s\S])*Đơn hoàn tất/);
    assert.match(filled, /<section aria-label="Toàn thời gian">(?:(?!<\/section>)[\s\S])*Bản ghi mua hàng(?:(?!<\/section>)[\s\S])*Đơn hoàn tất/);
    assert.match(filled, /thời điểm hoàn tất/);
    assert.doesNotMatch(filled, /Lượt PURCHASE/);
    const withoutOrderCounts = { ...data, completedOrders: undefined };
    assert.match(render({ data: withoutOrderCounts }), /—/);
  } finally { await vite.close(); }
});

test("admin AI query parameter opens recommendation tab while overview stays available", async () => {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  try {
    const { AdminAiMonitoringView } = await vite.ssrLoadModule("/src/pages/admin/AdminAiMonitoring.jsx");
    const render = (url) => renderToString(React.createElement(MemoryRouter, { initialEntries: [url] },
      React.createElement(AdminAiMonitoringView, { loading: true })));
    const recommendations = render("/admin/ai?tab=recommendations");
    assert.match(recommendations, /Hoạt động hệ thống gợi ý/);
    assert.match(recommendations, /aria-selected="true"[^>]*>Gợi ý/);
    assert.doesNotMatch(recommendations, /Đang tải dữ liệu theo dõi/);
    assert.match(render("/admin/ai"), /Đang tải dữ liệu theo dõi/);
    assert.match(render("/admin/ai?tab=unknown"), /Đang tải dữ liệu theo dõi/);
  } finally { await vite.close(); }
});

test("legacy recommendations route redirects to the admin AI recommendation tab", async () => {
  const source = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(source, /path="recommendations" element=\{<Navigate to="\/admin\/ai\?tab=recommendations" replace/);
});
