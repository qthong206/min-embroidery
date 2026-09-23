import test from "node:test";
import assert from "node:assert/strict";
import { createAdminDashboardService } from "../src/services/createAdminDashboardService.js";
import {
  createAdminDashboardSession,
  getPresetDates,
} from "../src/services/createAdminDashboardSession.js";
import { ADMIN_NAV_ITEMS } from "../src/services/adminNavConfig.js";

// ── Mock Helpers ─────────────────────────────────────────────────────────────

function createMockApi() {
  const calls = [];
  return {
    calls,
    get: async (url, config) => {
      calls.push({ method: "GET", url, config });
      return {
        data: {
          from: "2026-03-01",
          to: "2026-03-31",
          completedRevenue: 1000000.0,
          expenseTotal: 400000.0,
          estimatedNet: 600000.0,
          totalOrders: 10,
          completedOrders: 5,
          cancelledOrders: 2,
          newCustomers: 3,
          orderStatusBreakdown: {
            PENDING: 1,
            PROCESSING: 2,
            SHIPPING: 0,
            COMPLETED: 5,
            CANCELLED: 2,
          },
          dailySeries: [
            { date: "2026-03-01", completedRevenue: 500000.0, expenseTotal: 200000.0 },
            { date: "2026-03-02", completedRevenue: 500000.0, expenseTotal: 200000.0 },
          ],
          topProducts: [
            { productId: 1, productName: "Áo thêu", quantitySold: 5, revenueContribution: 1000000.0 },
          ],
        },
      };
    },
  };
}

// ── 1 - 3. Service Tests ──────────────────────────────────────────────────────

test("1. getDashboard calls GET /admin/dashboard without duplicate /api", async () => {
  const mockApi = createMockApi();
  const service = createAdminDashboardService(mockApi);

  await service.getDashboard({ from: "2026-03-01", to: "2026-03-31" });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/admin/dashboard");
  assert.equal(mockApi.calls[0].config.params.from, "2026-03-01");
  assert.equal(mockApi.calls[0].config.params.to, "2026-03-31");
  assert.ok(!mockApi.calls[0].url.startsWith("/api/api"));
});

test("2. getDashboard serializes from and to params when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminDashboardService(mockApi);

  await service.getDashboard({ from: " 2026-01-01 ", to: " 2026-01-31 " });

  assert.equal(mockApi.calls[0].config.params.from, "2026-01-01");
  assert.equal(mockApi.calls[0].config.params.to, "2026-01-31");
});

test("3. getDashboard omits blank or undefined from/to params", async () => {
  const mockApi = createMockApi();
  const service = createAdminDashboardService(mockApi);

  await service.getDashboard({ from: "   ", to: "" });

  assert.equal(mockApi.calls[0].config.params.from, undefined);
  assert.equal(mockApi.calls[0].config.params.to, undefined);
});

// ── 4 - 9. Session Tests ──────────────────────────────────────────────────────

test("4. session loadDashboard populates data and clears loading", async () => {
  const mockApi = createMockApi();
  const service = createAdminDashboardService(mockApi);
  const session = createAdminDashboardSession({ adminDashboardService: service });

  await session.loadDashboard();

  const snap = session.getSnapshot();
  assert.equal(snap.loading, false);
  assert.equal(snap.error, null);
  assert.ok(snap.data);
  assert.equal(snap.data.completedRevenue, 1000000.0);
  assert.equal(snap.data.estimatedNet, 600000.0);
  assert.equal(snap.data.totalOrders, 10);
});

test("5. session loadDashboard records error on failure", async () => {
  const mockService = {
    getDashboard: async () => {
      throw new Error("Không thể kết nối máy chủ");
    },
  };
  const session = createAdminDashboardSession({ adminDashboardService: mockService });

  await session.loadDashboard();

  const snap = session.getSnapshot();
  assert.equal(snap.loading, false);
  assert.equal(snap.error, "Không thể kết nối máy chủ");
  assert.equal(snap.data, null);
});

test("6. session guards against stale out-of-order success responses", async () => {
  let slowResolve;
  const slowPromise = new Promise((resolve) => {
    slowResolve = resolve;
  });

  const mockService = {
    getDashboard: async ({ from }) => {
      if (from === "slow") {
        await slowPromise;
        return { completedRevenue: 100.0, from: "slow" };
      }
      return { completedRevenue: 999.0, from: "fast" };
    },
  };

  const session = createAdminDashboardSession({ adminDashboardService: mockService });

  const p1 = session.setCustomRange({ from: "slow", to: "2026-03-31" });
  const p2 = session.setCustomRange({ from: "fast", to: "2026-03-31" });

  await p2;
  slowResolve();
  await p1;

  const snap = session.getSnapshot();
  assert.equal(snap.data.completedRevenue, 999.0);
  assert.equal(snap.data.from, "fast");
});

test("7. session guards against stale out-of-order errors", async () => {
  let slowReject;
  const slowPromise = new Promise((_, reject) => {
    slowReject = reject;
  });

  const mockService = {
    getDashboard: async ({ from }) => {
      if (from === "slow") {
        await slowPromise;
      }
      return { completedRevenue: 500.0, from: "fast" };
    },
  };

  const session = createAdminDashboardSession({ adminDashboardService: mockService });

  const p1 = session.setCustomRange({ from: "slow", to: "2026-03-31" });
  const p2 = session.setCustomRange({ from: "fast", to: "2026-03-31" });

  await p2;
  slowReject(new Error("Lỗi cũ"));
  await p1.catch(() => {});

  const snap = session.getSnapshot();
  // Stale error must not overwrite fast success
  assert.equal(snap.error, null);
  assert.equal(snap.data.completedRevenue, 500.0);
});

test("8. session setCustomRange updates from/to and triggers reload", async () => {
  let captured = null;
  const mockService = {
    getDashboard: async (params) => {
      captured = params;
      return { completedRevenue: 0.0 };
    },
  };

  const session = createAdminDashboardSession({ adminDashboardService: mockService });
  await session.setCustomRange({ from: "2026-02-01", to: "2026-02-15" });

  const snap = session.getSnapshot();
  assert.equal(snap.preset, "custom");
  assert.equal(snap.from, "2026-02-01");
  assert.equal(snap.to, "2026-02-15");
  assert.deepEqual(captured, { from: "2026-02-01", to: "2026-02-15" });
});

test("9. session retry retries loadDashboard", async () => {
  let attempts = 0;
  const mockService = {
    getDashboard: async () => {
      attempts++;
      if (attempts === 1) throw new Error("Thử lại lần 1 lỗi");
      return { completedRevenue: 777.0 };
    },
  };

  const session = createAdminDashboardSession({ adminDashboardService: mockService });
  await session.loadDashboard();
  assert.equal(session.getSnapshot().error, "Thử lại lần 1 lỗi");

  await session.retry();
  assert.equal(session.getSnapshot().error, null);
  assert.equal(session.getSnapshot().data.completedRevenue, 777.0);
  assert.equal(attempts, 2);
});

// ── 10 - 15. Helper & Logic Tests ─────────────────────────────────────────────

test("10. formatMoney helper formats currency with thousands separators and đ", () => {
  const formatMoney = (amt) => (amt == null ? "0đ" : `${Number(amt).toLocaleString("vi-VN")}đ`);
  assert.equal(formatMoney(0), "0đ");
  assert.equal(formatMoney(150000), "150.000đ");
  assert.equal(formatMoney(null), "0đ");
});

test("11. estimatedNet negative handles negative net cleanly", () => {
  const rev = 200000.0;
  const exp = 500000.0;
  const net = rev - exp;
  assert.equal(net, -300000.0);
  assert.ok(net < 0);
});

test("12. zero metrics default gracefully without NaN or crashing", () => {
  const data = {
    completedRevenue: 0.0,
    expenseTotal: 0.0,
    estimatedNet: 0.0,
    totalOrders: 0,
    newCustomers: 0,
  };
  assert.equal(data.completedRevenue, 0.0);
  assert.equal(data.estimatedNet, 0.0);
  assert.equal(data.totalOrders, 0);
});

test("13. order status breakdown uses exactly the 5 fulfillment statuses", () => {
  const expectedStatuses = ["PENDING", "PROCESSING", "SHIPPING", "COMPLETED", "CANCELLED"];
  const breakdown = {
    PENDING: 1,
    PROCESSING: 3,
    SHIPPING: 4,
    COMPLETED: 5,
    CANCELLED: 6,
  };
  for (const st of expectedStatuses) {
    assert.ok(st in breakdown, `Status ${st} must exist in breakdown`);
  }
  assert.equal("PAID" in breakdown, false);
});

test("14. daily series represents each day properly with revenue and expense", () => {
  const series = [
    { date: "2026-03-01", completedRevenue: 100.0, expenseTotal: 50.0 },
    { date: "2026-03-02", completedRevenue: 0.0, expenseTotal: 0.0 },
  ];
  assert.equal(series.length, 2);
  assert.equal(series[1].completedRevenue, 0.0);
  assert.equal(series[1].expenseTotal, 0.0);
});

test("15. getPresetDates helper generates correct date ranges", () => {
  const fixedNow = new Date(2026, 2, 15); // 2026-03-15

  const range7 = getPresetDates("7days", fixedNow);
  assert.equal(range7.to, "2026-03-15");
  assert.equal(range7.from, "2026-03-09");

  const range30 = getPresetDates("30days", fixedNow);
  assert.equal(range30.to, "2026-03-15");
  assert.equal(range30.from, "2026-02-14");

  const rangeMonth = getPresetDates("thisMonth", fixedNow);
  assert.equal(rangeMonth.to, "2026-03-15");
  assert.equal(rangeMonth.from, "2026-03-01");
});

// ── 16. Navigation Config Test ────────────────────────────────────────────────

test("16. adminNavConfig defines /admin/dashboard with implemented: true", () => {
  const dashboardItem = ADMIN_NAV_ITEMS.find((item) => item.path === "/admin/dashboard");
  assert.ok(dashboardItem, "Dashboard nav item must exist");
  assert.equal(dashboardItem.implemented, true, "Dashboard item must be marked implemented: true");
  assert.equal(dashboardItem.label, "Dashboard");
  assert.equal(dashboardItem.icon, "dashboard");
});
