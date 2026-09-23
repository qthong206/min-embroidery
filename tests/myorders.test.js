import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createOrderService } from "../src/services/createOrderService.js";
import { createMyOrdersSession } from "../src/services/createMyOrdersSession.js";
import {
  getStatusConfig,
  getPaymentStatusConfig,
  ORDER_STATUS_MAP,
  PAYMENT_STATUS_MAP,
  FALLBACK_STATUS,
  canCustomerCancelOrder,
} from "../src/services/orderStatusConfig.js";
import { apiError } from "../src/services/apiError.js";

test("customer order UI uses outline icons instead of emoji", async () => {
  const source = await readFile(new URL("../src/pages/MyOrders.jsx", import.meta.url), "utf8");
  for (const icon of ["UserIcon", "CreditCardIcon", "TruckIcon", "PackageIcon", "AlertCircleIcon", "RefreshIcon"]) {
    assert.match(source, new RegExp(`<${icon}`));
  }
  assert.doesNotMatch(source, /[👤💳🚚📦⏳😕]/u);
});

// ── Mock helpers ──────────────────────────────────────────────────────────────

function createMockApi() {
  const calls = [];
  return {
    calls,
    get: async (url) => {
      calls.push({ method: "GET", url });
      return { data: [] };
    },
    post: async (url, body) => {
      calls.push({ method: "POST", url, body });
      return { data: { id: 100, ...body } };
    },
  };
}

function makeOrder(overrides = {}) {
  return {
    id: 1,
    status: "PENDING",
    paymentStatus: "UNCONFIRMED",
    customerName: "Nguyễn Văn A",
    customerPhone: "0901234567",
    shippingAddress: "123 Cầu Giấy, Hà Nội",
    paymentMethod: "COD",
    qrCodeData: null,
    shippingFee: 30000,
    isExpressShipping: false,
    totalAmount: 330000,
    createdAt: "2026-09-18T10:00:00",
    items: [
      {
        productId: 5,
        productName: "Áo thêu hoa",
        productImage: "ao.jpg",
        price: 300000,
        quantity: 1,
        note: "",
        subtotal: 300000,
      },
    ],
    ...overrides,
  };
}

// ── 1. getMyOrders gọi đúng endpoint ─────────────────────────────────────────
test("1. getMyOrders calls GET /orders/my", async () => {
  const mockApi = createMockApi();
  let capturedUrl;
  mockApi.get = async (url) => {
    capturedUrl = url;
    return { data: [] };
  };

  const service = createOrderService(mockApi);
  const result = await service.getMyOrders();

  assert.equal(capturedUrl, "/orders/my");
  assert.deepEqual(result, []);
});

// ── 2. getMyOrders trả mảng rỗng khi response không phải array ───────────────
test("2. getMyOrders returns empty array when response is not an array", async () => {
  const mockApi = createMockApi();
  mockApi.get = async () => ({ data: null });

  const service = createOrderService(mockApi);
  const result = await service.getMyOrders();

  assert.deepEqual(result, []);
});

// ── 3. getOrderStatus gọi đúng endpoint ──────────────────────────────────────
test("3. getOrderStatus calls GET /orders/{id}/status", async () => {
  const mockApi = createMockApi();
  let capturedUrl;
  const mockOrder = makeOrder({ id: 42, status: "SHIPPING" });
  mockApi.get = async (url) => {
    capturedUrl = url;
    return { data: mockOrder };
  };

  const service = createOrderService(mockApi);
  const result = await service.getOrderStatus(42);

  assert.equal(capturedUrl, "/orders/42/status");
  assert.equal(result.id, 42);
  assert.equal(result.status, "SHIPPING");
});

// ── 4. Session: empty orders state ───────────────────────────────────────────
test("4. session starts with empty orders and sets loading during fetch", async () => {
  let resolveOrders;
  const p = new Promise((res) => { resolveOrders = res; });
  const orderService = { getMyOrders: async () => p, getOrderStatus: async () => ({}) };

  const session = createMyOrdersSession({ orderService });

  // Before load: not loading yet
  assert.deepEqual(session.getSnapshot().orders, []);
  assert.equal(session.getSnapshot().loading, false);

  // Start loading
  const pending = session.loadOrders();
  assert.equal(session.getSnapshot().loading, true);

  // Resolve
  resolveOrders([]);
  await pending;

  assert.equal(session.getSnapshot().loading, false);
  assert.deepEqual(session.getSnapshot().orders, []);
  assert.equal(session.getSnapshot().error, null);
});

// ── 5. Session: render danh sách order từ backend ─────────────────────────────
test("5. session stores orders returned by backend", async () => {
  const order1 = makeOrder({ id: 1, status: "PENDING" });
  const order2 = makeOrder({ id: 2, status: "COMPLETED", totalAmount: 500000 });
  const orderService = {
    getMyOrders: async () => [order1, order2],
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  const state = session.getSnapshot();
  assert.equal(state.orders.length, 2);
  assert.equal(state.orders[0].id, 1);
  assert.equal(state.orders[1].id, 2);
  assert.equal(state.error, null);
});

// ── 6. Status mapping — only real backend statuses ────────────────────────────
test("6. getStatusConfig returns correct label for all real backend statuses", () => {
  const expected = {
    PENDING: "Chờ xác nhận",
    PROCESSING: "Đang xử lý",
    SHIPPING: "Đang giao hàng",
    COMPLETED: "Hoàn tất",
    CANCELLED: "Đã hủy",
  };

  for (const [status, label] of Object.entries(expected)) {
    const cfg = getStatusConfig(status);
    assert.equal(cfg.label, label, `Status ${status} should map to '${label}'`);
    // Must not be the fallback
    assert.notEqual(cfg, FALLBACK_STATUS);
  }
});

// ── 7. Status mapping — invented status falls back ────────────────────────────
test("7. getStatusConfig returns fallback for unknown status — does not invent status", () => {
  const unknownStatuses = ["REFUNDED", "ON_HOLD", "AWAITING_PICKUP", "", null, undefined, "RANDOM"];
  for (const s of unknownStatuses) {
    const cfg = getStatusConfig(s);
    assert.equal(cfg.label, "Không xác định", `Unknown status '${s}' must fall back`);
  }
});

// ── 8. Fulfillment and payment maps remain separate ──────────────────────────
test("8. status maps separate the 5 fulfillment states from payment", () => {
  const keys = Object.keys(ORDER_STATUS_MAP).sort();
  assert.deepEqual(keys, ["CANCELLED", "COMPLETED", "PENDING", "PROCESSING", "SHIPPING"]);
  assert.deepEqual(Object.keys(PAYMENT_STATUS_MAP).sort(), ["PAID", "UNCONFIRMED", "UNKNOWN"]);
  assert.equal(getPaymentStatusConfig("PAID").label, "Đã thanh toán");
  assert.equal(getStatusConfig("PAID"), FALLBACK_STATUS);
});

// ── 9. Session: expand/collapse toggle ───────────────────────────────────────
test("9. toggleExpand opens and closes order detail", async () => {
  const orderService = {
    getMyOrders: async () => [makeOrder({ id: 10 })],
    getOrderStatus: async () => ({}),
  };
  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  assert.equal(session.getSnapshot().expandedId, null);

  session.toggleExpand(10);
  assert.equal(session.getSnapshot().expandedId, 10);

  session.toggleExpand(10);
  assert.equal(session.getSnapshot().expandedId, null);
});

// ── 10. Session: expand different order collapses previous ────────────────────
test("10. toggleExpand another order collapses the previously expanded one", async () => {
  const orderService = {
    getMyOrders: async () => [makeOrder({ id: 10 }), makeOrder({ id: 20 })],
    getOrderStatus: async () => ({}),
  };
  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  session.toggleExpand(10);
  assert.equal(session.getSnapshot().expandedId, 10);

  session.toggleExpand(20);
  assert.equal(session.getSnapshot().expandedId, 20);
});

// ── 11. Session: refreshOrderStatus only updates that order ───────────────────
test("11. refreshOrderStatus updates only the refreshed order and does not affect others", async () => {
  const order1 = makeOrder({ id: 1, status: "PENDING" });
  const order2 = makeOrder({ id: 2, status: "PENDING", totalAmount: 500000 });
  const updatedOrder1 = { ...order1, status: "PROCESSING" };

  let refreshCallOrderId;
  const orderService = {
    getMyOrders: async () => [order1, order2],
    getOrderStatus: async (id) => {
      refreshCallOrderId = id;
      return updatedOrder1;
    },
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  assert.equal(session.getSnapshot().orders[0].status, "PENDING");
  assert.equal(session.getSnapshot().orders[1].status, "PENDING");

  await session.refreshOrderStatus(1);

  assert.equal(refreshCallOrderId, 1);
  const state = session.getSnapshot();
  assert.equal(state.orders[0].status, "PROCESSING");
  assert.equal(state.orders[1].status, "PENDING", "Order 2 must not be affected");
  assert.equal(state.orders[1].totalAmount, 500000, "Order 2 data must not be affected");
});

// ── 12. Session: refreshOrderStatus shows refreshingId during fetch ───────────
test("12. refreshOrderStatus sets refreshingId while in flight and clears it after", async () => {
  const order1 = makeOrder({ id: 5, status: "PENDING" });
  let resolveRefresh;
  const p = new Promise((res) => { resolveRefresh = res; });

  const orderService = {
    getMyOrders: async () => [order1],
    getOrderStatus: async () => p,
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  assert.equal(session.getSnapshot().refreshingId, null);

  const pending = session.refreshOrderStatus(5);
  assert.equal(session.getSnapshot().refreshingId, 5);

  resolveRefresh({ ...order1, status: "PROCESSING" });
  await pending;

  assert.equal(session.getSnapshot().refreshingId, null);
  assert.equal(session.getSnapshot().orders[0].status, "PROCESSING");
});

// ── 13. Session: API error on loadOrders ─────────────────────────────────────
test("13. loadOrders error sets error message and orders stays empty", async () => {
  const orderService = {
    getMyOrders: async () => {
      const err = new Error("Network error");
      err.response = { status: 503, data: { message: "Service unavailable" } };
      throw err;
    },
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService, normalizeError: apiError });
  await session.loadOrders();

  const state = session.getSnapshot();
  assert.deepEqual(state.orders, []);
  assert.ok(state.error, "error must be set");
  assert.match(state.error, /không khả dụng|unavailable|thử lại/i);
  assert.equal(state.loading, false);
});

// ── 14. Session: refreshOrderStatus error captures refreshError ───────────────
test("14. refreshOrderStatus failure sets refreshError with order id and message", async () => {
  const order1 = makeOrder({ id: 7, status: "PENDING" });
  const orderService = {
    getMyOrders: async () => [order1],
    getOrderStatus: async () => {
      const err = new Error("Not found");
      err.response = { status: 404, data: { message: "Đơn hàng không tồn tại." } };
      throw err;
    },
  };

  const session = createMyOrdersSession({ orderService, normalizeError: apiError });
  await session.loadOrders();
  await session.refreshOrderStatus(7);

  const state = session.getSnapshot();
  assert.equal(state.refreshingId, null);
  assert.ok(state.refreshError);
  assert.equal(state.refreshError.id, 7);
  assert.match(state.refreshError.message, /không tồn tại|thử lại/i);
  // Orders unchanged
  assert.equal(state.orders[0].status, "PENDING");
});

// ── 15. Session: COD order — no qrCodeData ────────────────────────────────────
test("15. COD order has qrCodeData null and paymentMethod COD", async () => {
  const codOrder = makeOrder({ id: 20, paymentMethod: "COD", qrCodeData: null });
  const orderService = {
    getMyOrders: async () => [codOrder],
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  const order = session.getSnapshot().orders[0];
  assert.equal(order.paymentMethod, "COD");
  assert.equal(order.qrCodeData, null);
});

// ── 16. Session: VIETQR order — has qrCodeData ───────────────────────────────
test("16. VIETQR order preserves qrCodeData from backend for display", async () => {
  const qrUrl = "https://img.vietqr.io/image/BIDV-123-qr_only.png?amount=330000";
  const vietQrOrder = makeOrder({
    id: 30,
    paymentMethod: "VIETQR",
    qrCodeData: qrUrl,
  });
  const orderService = {
    getMyOrders: async () => [vietQrOrder],
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  const order = session.getSnapshot().orders[0];
  assert.equal(order.paymentMethod, "VIETQR");
  assert.equal(order.qrCodeData, qrUrl);
});

// ── 17. OrderItem snapshot — uses stored price, not invent ───────────────────
test("17. order items preserve price snapshot (price, quantity, subtotal) from backend", async () => {
  const order = makeOrder({
    items: [
      { productId: 3, productName: "Áo thêu", productImage: "img.jpg", price: 299000, quantity: 2, note: "", subtotal: 598000 },
    ],
  });
  const orderService = {
    getMyOrders: async () => [order],
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  const item = session.getSnapshot().orders[0].items[0];
  assert.equal(item.price, 299000, "Price must be the snapshot price, not re-fetched");
  assert.equal(item.quantity, 2);
  assert.equal(item.subtotal, 598000);
});

// ── 18. Session: shippingFee and totalAmount from backend ─────────────────────
test("18. orders expose shippingFee and totalAmount from backend (not recalculated)", async () => {
  const order = makeOrder({ shippingFee: 45000, totalAmount: 745000 });
  const orderService = {
    getMyOrders: async () => [order],
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  const o = session.getSnapshot().orders[0];
  assert.equal(o.shippingFee, 45000);
  assert.equal(o.totalAmount, 745000);
});

// ── 19. Session: retry after error resets error and loads ─────────────────────
test("19. calling loadOrders again after error retries and succeeds", async () => {
  let attempt = 0;
  const orderService = {
    getMyOrders: async () => {
      attempt++;
      if (attempt === 1) {
        const err = new Error("Network down");
        err.response = { status: 0 };
        throw err;
      }
      return [makeOrder({ id: 99 })];
    },
    getOrderStatus: async () => ({}),
  };

  const session = createMyOrdersSession({ orderService, normalizeError: apiError });
  await session.loadOrders();

  assert.ok(session.getSnapshot().error);
  assert.deepEqual(session.getSnapshot().orders, []);

  await session.loadOrders();
  assert.equal(session.getSnapshot().error, null);
  assert.equal(session.getSnapshot().orders.length, 1);
  assert.equal(session.getSnapshot().orders[0].id, 99);
});

// ── 20. Session: double refresh on same order is debounced ───────────────────
test("20. refreshOrderStatus ignores concurrent call on same order id", async () => {
  const order1 = makeOrder({ id: 5, status: "PENDING" });
  let callCount = 0;
  let resolveFirst;
  const firstCall = new Promise((res) => { resolveFirst = res; });

  const orderService = {
    getMyOrders: async () => [order1],
    getOrderStatus: async () => {
      callCount++;
      return firstCall;
    },
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  // Both refreshes are for the same order id
  const p1 = session.refreshOrderStatus(5);
  const p2 = session.refreshOrderStatus(5); // should be ignored

  resolveFirst({ ...order1, status: "PROCESSING" });
  await Promise.all([p1, p2]);

  assert.equal(callCount, 1, "getOrderStatus must only be called once");
  assert.equal(session.getSnapshot().orders[0].status, "PROCESSING");
});

// ── 21. cancelOrder calls POST /orders/{id}/cancel with no body ───────────────
test("21. cancelOrder calls POST /orders/{id}/cancel with no body", async () => {
  const mockApi = createMockApi();
  let capturedUrl;
  let capturedBody;
  mockApi.post = async (url, body) => {
    capturedUrl = url;
    capturedBody = body;
    return { data: makeOrder({ id: 42, status: "CANCELLED" }) };
  };

  const service = createOrderService(mockApi);
  const result = await service.cancelOrder(42);

  assert.equal(capturedUrl, "/orders/42/cancel");
  assert.equal(capturedBody, undefined);
  assert.equal(result.id, 42);
  assert.equal(result.status, "CANCELLED");
});

// ── 22. canCustomerCancelOrder eligibility helper ────────────────────────────
test("22. canCustomerCancelOrder: PENDING + UNCONFIRMED => true", () => {
  assert.equal(canCustomerCancelOrder({ status: "PENDING", paymentStatus: "UNCONFIRMED" }), true);
  assert.equal(canCustomerCancelOrder({ status: "pending", paymentStatus: "unconfirmed" }), true);
});

test("23. canCustomerCancelOrder: PENDING + PAID/UNKNOWN => false", () => {
  assert.equal(canCustomerCancelOrder({ status: "PENDING", paymentStatus: "PAID" }), false);
  assert.equal(canCustomerCancelOrder({ status: "PENDING", paymentStatus: "UNKNOWN" }), false);
});

test("24. canCustomerCancelOrder: PROCESSING => false", () => {
  assert.equal(canCustomerCancelOrder({ status: "PROCESSING" }), false);
});

test("25. canCustomerCancelOrder: SHIPPING => false", () => {
  assert.equal(canCustomerCancelOrder({ status: "SHIPPING" }), false);
});

test("26. canCustomerCancelOrder: COMPLETED => false", () => {
  assert.equal(canCustomerCancelOrder({ status: "COMPLETED" }), false);
});

test("27. canCustomerCancelOrder: CANCELLED => false", () => {
  assert.equal(canCustomerCancelOrder({ status: "CANCELLED" }), false);
});

test("28. canCustomerCancelOrder: unknown / null / undefined => false", () => {
  assert.equal(canCustomerCancelOrder({ status: "FOOBAR" }), false);
  assert.equal(canCustomerCancelOrder({ status: null }), false);
  assert.equal(canCustomerCancelOrder({ status: undefined }), false);
  assert.equal(canCustomerCancelOrder(null), false);
  assert.equal(canCustomerCancelOrder(undefined), false);
  assert.equal(canCustomerCancelOrder({}), false);
});

// ── 29. Session: promptCancelOrder and dismissCancelPrompt ───────────────────
test("29. promptCancelOrder sets cancelConfirmId and dismiss clears it", () => {
  const session = createMyOrdersSession({ orderService: {} });
  assert.equal(session.getSnapshot().cancelConfirmId, null);

  session.promptCancelOrder(10);
  assert.equal(session.getSnapshot().cancelConfirmId, 10);

  session.dismissCancelPrompt();
  assert.equal(session.getSnapshot().cancelConfirmId, null);
});

// ── 30. Session: cancelOrder replaces exact order and preserves others ────────
test("30. cancelOrder replaces exact order and preserves other orders", async () => {
  const o1 = makeOrder({ id: 1, status: "PENDING" });
  const o2 = makeOrder({ id: 2, status: "PROCESSING" });

  const orderService = {
    getMyOrders: async () => [o1, o2],
    cancelOrder: async (id) => {
      assert.equal(id, 1);
      return { ...o1, status: "CANCELLED" };
    },
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();
  session.toggleExpand(1);

  assert.equal(session.getSnapshot().expandedId, 1);

  await session.cancelOrder(1);

  const snapshot = session.getSnapshot();
  assert.equal(snapshot.orders[0].id, 1);
  assert.equal(snapshot.orders[0].status, "CANCELLED");
  assert.equal(snapshot.orders[1].id, 2);
  assert.equal(snapshot.orders[1].status, "PROCESSING");
  assert.equal(snapshot.expandedId, 1, "expandedId must be preserved");
  assert.equal(snapshot.cancellingId, null);
  assert.equal(snapshot.cancelConfirmId, null);
  assert.equal(snapshot.cancelError, null);
  assert.ok(snapshot.cancelSuccess);
  assert.equal(snapshot.cancelSuccess.id, 1);
});

// ── 31. Session: duplicate concurrent cancel click is debounced ──────────────
test("31. cancelOrder ignores concurrent call on same order id", async () => {
  const o1 = makeOrder({ id: 7, status: "PENDING" });
  let callCount = 0;
  let resolveFirst;
  const firstCall = new Promise((res) => { resolveFirst = res; });

  const orderService = {
    getMyOrders: async () => [o1],
    cancelOrder: async () => {
      callCount++;
      return firstCall;
    },
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();

  const p1 = session.cancelOrder(7);
  const p2 = session.cancelOrder(7); // should be ignored

  resolveFirst({ ...o1, status: "CANCELLED" });
  await Promise.all([p1, p2]);

  assert.equal(callCount, 1, "cancelOrder must only be called once");
  assert.equal(session.getSnapshot().orders[0].status, "CANCELLED");
});

// ── 32. Session: failed cancel does not change local order status ────────────
test("32. failed cancel leaves order status intact and records cancelError", async () => {
  const o1 = makeOrder({ id: 15, status: "PENDING" });

  const orderService = {
    getMyOrders: async () => [o1],
    cancelOrder: async () => {
      const err = new Error("Đơn hàng không thể hủy ở trạng thái hiện tại.");
      err.response = { data: { code: "ORDER_CANNOT_BE_CANCELLED", message: "Đơn hàng không thể hủy ở trạng thái hiện tại." } };
      throw err;
    },
  };

  const session = createMyOrdersSession({ orderService, normalizeError: apiError });
  await session.loadOrders();
  session.toggleExpand(15);

  await session.cancelOrder(15);

  const snapshot = session.getSnapshot();
  // Local order status MUST remain PENDING — not CANCELLED!
  assert.equal(snapshot.orders[0].status, "PENDING");
  assert.equal(snapshot.expandedId, 15);
  assert.equal(snapshot.cancellingId, null);
  assert.ok(snapshot.cancelError);
  assert.equal(snapshot.cancelError.id, 15);
  assert.equal(snapshot.cancelError.message, "Đơn hàng không thể hủy ở trạng thái hiện tại.");
  assert.equal(snapshot.cancelSuccess, null);
});

// ── 33. canCustomerCancelOrder is false on cancelled order response ──────────
test("33. canCustomerCancelOrder becomes false after order is CANCELLED", async () => {
  const o1 = makeOrder({ id: 20, status: "PENDING" });
  assert.equal(canCustomerCancelOrder(o1), true);

  const orderService = {
    getMyOrders: async () => [o1],
    cancelOrder: async () => ({ ...o1, status: "CANCELLED" }),
  };

  const session = createMyOrdersSession({ orderService });
  await session.loadOrders();
  await session.cancelOrder(20);

  const cancelledOrder = session.getSnapshot().orders[0];
  assert.equal(cancelledOrder.status, "CANCELLED");
  assert.equal(canCustomerCancelOrder(cancelledOrder), false);
});
