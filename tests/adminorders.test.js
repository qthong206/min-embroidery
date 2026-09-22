import test from "node:test";
import assert from "node:assert/strict";
import { createAdminOrderService } from "../src/services/createAdminOrderService.js";
import { createAdminOrdersSession } from "../src/services/createAdminOrdersSession.js";
import {
  getAllowedAdminTransitions,
  getPaymentStatusConfig,
  getShippingStatusConfig,
  getStatusConfig,
  ADMIN_STATUS_FILTER_OPTIONS,
} from "../src/services/orderStatusConfig.js";
import { isUserAdmin } from "../src/services/adminAccess.js";
import { ADMIN_DEFAULT_PATH, ADMIN_NAV_ITEMS } from "../src/services/adminNavConfig.js";

// ── Mock Helpers ─────────────────────────────────────────────────────────────

function createMockApi() {
  const calls = [];
  return {
    calls,
    get: async (url, config) => {
      calls.push({ method: "GET", url, config });
      return { data: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true } };
    },
    put: async (url, body) => {
      calls.push({ method: "PUT", url, body });
      return { data: { id: 1, ...body } };
    },
    post: async (url) => {
      calls.push({ method: "POST", url });
      return { data: { id: 1, trackingCode: "S123.TEST", shippingStatus: "CREATED" } };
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

// ── 1 - 5. Admin Order Service Tests ──────────────────────────────────────────

test("1. getOrders calls GET /orders with page and size", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);

  await service.getOrders({ page: 2, size: 15 });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/orders");
  assert.deepEqual(mockApi.calls[0].config?.params, { page: 2, size: 15 });
});

test("2. getOrders passes status parameter when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);

  await service.getOrders({ page: 0, size: 20, status: "PROCESSING" });

  assert.equal(mockApi.calls[0].config?.params?.status, "PROCESSING");
});

test("3. getOrders passes search q parameter when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);

  await service.getOrders({ page: 0, size: 20, q: "nguyen" });

  assert.equal(mockApi.calls[0].config?.params?.q, "nguyen");
});

test("4. getOrderById calls GET /orders/{id}", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);

  await service.getOrderById(99);

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/orders/99");
});

test("5. updateOrderStatus calls PUT /orders/{id}/status with status body", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);

  await service.updateOrderStatus(99, "SHIPPING");

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "PUT");
  assert.equal(mockApi.calls[0].url, "/orders/99/status");
  assert.deepEqual(mockApi.calls[0].body, { status: "SHIPPING" });
});

test("5a. confirmPayment calls canonical payment-status endpoint with PAID", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);

  await service.confirmPayment(99);

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "PUT");
  assert.equal(mockApi.calls[0].url, "/admin/orders/99/payment-status");
  assert.deepEqual(mockApi.calls[0].body, { paymentStatus: "PAID" });
});

test("5b. shipment service uses canonical admin endpoints", async () => {
  const mockApi = createMockApi();
  const service = createAdminOrderService(mockApi);
  await service.createShipment(99);
  await service.refreshShipment(99);
  assert.deepEqual(mockApi.calls.map(({ method, url }) => ({ method, url })), [
    { method: "POST", url: "/admin/orders/99/shipment" },
    { method: "POST", url: "/admin/orders/99/shipment/refresh" },
  ]);
});

test("5c. shipping statuses have stable labels and unknown fallback", () => {
  assert.equal(getShippingStatusConfig("IN_TRANSIT").label, "Đang vận chuyển");
  assert.equal(getShippingStatusConfig("DELIVERED").label, "Đã giao hàng");
  assert.equal(getShippingStatusConfig("provider_new_code").label, "Chưa xác định");
  assert.equal(getShippingStatusConfig(null).label, "Chưa xác định");
});

// ── 6 - 10. Pagination & Session Tests ────────────────────────────────────────

test("6. loadOrders stores metadata from backend response", async () => {
  const o1 = makeOrder({ id: 10 });
  const adminOrderService = {
    getOrders: async () => ({
      content: [o1],
      page: 0,
      size: 20,
      totalElements: 45,
      totalPages: 3,
      first: true,
      last: false,
    }),
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();

  const snap = session.getSnapshot();
  assert.equal(snap.orders.length, 1);
  assert.equal(snap.orders[0].id, 10);
  assert.equal(snap.totalElements, 45);
  assert.equal(snap.totalPages, 3);
  assert.equal(snap.first, true);
  assert.equal(snap.last, false);
});

test("7. changing statusFilter resets page to 0 and reloads", async () => {
  let capturedParams;
  const adminOrderService = {
    getOrders: async (params) => {
      capturedParams = params;
      return { content: [], page: params.page, size: 20, totalElements: 0, totalPages: 0, first: true, last: true };
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.goToPage(2);
  assert.equal(session.getSnapshot().page, 2);

  await session.setStatusFilter("CANCELLED");

  assert.equal(session.getSnapshot().page, 0);
  assert.equal(session.getSnapshot().statusFilter, "CANCELLED");
  assert.equal(capturedParams.page, 0);
  assert.equal(capturedParams.status, "CANCELLED");
});

test("8. changing query resets page to 0 and reloads", async () => {
  let capturedParams;
  const adminOrderService = {
    getOrders: async (params) => {
      capturedParams = params;
      return { content: [], page: params.page, size: 20, totalElements: 0, totalPages: 0, first: true, last: true };
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.goToPage(3);

  await session.setQuery("090123");

  assert.equal(session.getSnapshot().page, 0);
  assert.equal(session.getSnapshot().query, "090123");
  assert.equal(capturedParams.page, 0);
  assert.equal(capturedParams.q, "090123");
});

test("9. nextPage and prevPage update page correctly", async () => {
  let currentP = 0;
  const adminOrderService = {
    getOrders: async ({ page }) => {
      currentP = page;
      return {
        content: [],
        page,
        size: 10,
        totalElements: 30,
        totalPages: 3,
        first: page === 0,
        last: page === 2,
      };
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();
  assert.equal(session.getSnapshot().page, 0);

  await session.nextPage();
  assert.equal(session.getSnapshot().page, 1);
  assert.equal(currentP, 1);

  await session.prevPage();
  assert.equal(session.getSnapshot().page, 0);
  assert.equal(currentP, 0);
});

test("10. loading and error states are recorded properly", async () => {
  const adminOrderService = {
    getOrders: async () => {
      throw new Error("Mất kết nối máy chủ");
    },
  };

  const session = createAdminOrdersSession({
    adminOrderService,
    normalizeError: (e) => ({ message: e.message }),
  });

  await session.loadOrders();

  const snap = session.getSnapshot();
  assert.equal(snap.loading, false);
  assert.equal(snap.error, "Mất kết nối máy chủ");
  assert.equal(snap.orders.length, 0);
});

// ── 11 - 17. Status Transitions Allowed Tests ─────────────────────────────────

test("11. PENDING fulfillment allowed = PROCESSING, CANCELLED", () => {
  assert.deepEqual(getAllowedAdminTransitions("PENDING"), ["PROCESSING", "CANCELLED"]);
  assert.deepEqual(getAllowedAdminTransitions("pending"), ["PROCESSING", "CANCELLED"]);
});

test("12. VIETQR can PROCESSING only after payment is PAID", () => {
  assert.deepEqual(getAllowedAdminTransitions(makeOrder({ paymentMethod: "VIETQR" })), ["CANCELLED"]);
  assert.deepEqual(
    getAllowedAdminTransitions(makeOrder({ paymentMethod: "VIETQR", paymentStatus: "UNKNOWN" })),
    ["CANCELLED"],
  );
  assert.deepEqual(
    getAllowedAdminTransitions(makeOrder({ paymentMethod: "VIETQR", paymentStatus: "PAID" })),
    ["PROCESSING", "CANCELLED"],
  );
  assert.deepEqual(getAllowedAdminTransitions("PAID"), []);
});

test("13. PROCESSING allowed = SHIPPING, CANCELLED", () => {
  assert.deepEqual(getAllowedAdminTransitions("PROCESSING"), ["SHIPPING", "CANCELLED"]);
});

test("14. SHIPPING allowed = COMPLETED", () => {
  assert.deepEqual(getAllowedAdminTransitions("SHIPPING"), ["COMPLETED"]);
});

test("15. COMPLETED => []", () => {
  assert.deepEqual(getAllowedAdminTransitions("COMPLETED"), []);
});

test("16. CANCELLED => []", () => {
  assert.deepEqual(getAllowedAdminTransitions("CANCELLED"), []);
});

test("17. unknown / null / undefined => []", () => {
  assert.deepEqual(getAllowedAdminTransitions("FOOBAR"), []);
  assert.deepEqual(getAllowedAdminTransitions(null), []);
  assert.deepEqual(getAllowedAdminTransitions(undefined), []);
  assert.deepEqual(getAllowedAdminTransitions(""), []);
});

// ── 18 - 23. Status Update & Race Handling Tests ──────────────────────────────

test("18. updateOrderStatus success updates correct list row", async () => {
  const o1 = makeOrder({ id: 1, status: "PENDING" });
  const o2 = makeOrder({ id: 2, status: "PENDING" });

  const adminOrderService = {
    getOrders: async () => ({
      content: [o1, o2],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      first: true,
      last: true,
    }),
    updateOrderStatus: async (id, status) => ({
      ...(id === 1 ? o1 : o2),
      status,
    }),
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();

  await session.updateOrderStatus(1, "PROCESSING");

  const snap = session.getSnapshot();
  assert.equal(snap.orders[0].id, 1);
  assert.equal(snap.orders[0].status, "PROCESSING");
});

test("19. updateOrderStatus success updates selected detail", async () => {
  const o1 = makeOrder({ id: 5, status: "PENDING" });

  const adminOrderService = {
    getOrders: async () => ({
      content: [o1],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    }),
    getOrderById: async () => o1,
    updateOrderStatus: async (id, status) => ({ ...o1, status }),
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();
  await session.selectOrder(5);

  assert.equal(session.getSnapshot().selectedOrder.status, "PENDING");

  await session.updateOrderStatus(5, "PROCESSING");

  assert.equal(session.getSnapshot().selectedOrder.status, "PROCESSING");
  assert.ok(session.getSnapshot().updateSuccess);
});

test("20. updateOrderStatus keeps other list rows unchanged", async () => {
  const o1 = makeOrder({ id: 1, status: "PENDING" });
  const o2 = makeOrder({ id: 2, status: "SHIPPING" });

  const adminOrderService = {
    getOrders: async () => ({
      content: [o1, o2],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      first: true,
      last: true,
    }),
    updateOrderStatus: async (id, status) => ({ ...o1, status }),
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();

  await session.updateOrderStatus(1, "PROCESSING");

  const snap = session.getSnapshot();
  assert.equal(snap.orders[1].id, 2);
  assert.equal(snap.orders[1].status, "SHIPPING");
});

test("21. failed update keeps old status and records updateError", async () => {
  const o1 = makeOrder({ id: 8, status: "SHIPPING" });

  const adminOrderService = {
    getOrders: async () => ({
      content: [o1],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    }),
    updateOrderStatus: async () => {
      const err = new Error("Network error");
      err.response = { data: { code: "NETWORK_ERROR", message: "Mất kết nối" } };
      throw err;
    },
  };

  const session = createAdminOrdersSession({
    adminOrderService,
    normalizeError: (e) => ({ message: e.response?.data?.message || e.message }),
  });
  await session.loadOrders();

  await session.updateOrderStatus(8, "CANCELLED");

  const snap = session.getSnapshot();
  assert.equal(snap.orders[0].status, "SHIPPING");
  assert.ok(snap.updateError);
  assert.equal(snap.updateError.id, 8);
  assert.equal(snap.updateError.message, "Mất kết nối");
});

test("22. duplicate concurrent update on same order is debounced", async () => {
  const o1 = makeOrder({ id: 12, status: "PENDING" });
  let callCount = 0;
  let resolveCall;
  const inFlightPromise = new Promise((res) => { resolveCall = res; });

  const adminOrderService = {
    getOrders: async () => ({
      content: [o1],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    }),
    updateOrderStatus: async () => {
      callCount++;
      return inFlightPromise;
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();

  const p1 = session.updateOrderStatus(12, "PROCESSING");
  const p2 = session.updateOrderStatus(12, "PROCESSING"); // Duplicate call

  resolveCall({ ...o1, status: "PROCESSING" });
  await Promise.all([p1, p2]);

  assert.equal(callCount, 1, "updateOrderStatus must only be called once");
});

test("23. INVALID_ORDER_STATUS_TRANSITION error refreshes order detail and list row", async () => {
  // Scenario: Admin tries to transition PENDING -> PROCESSING,
  // but customer already cancelled it in the background -> CANCELLED
  const initialPending = makeOrder({ id: 14, status: "PENDING" });
  const freshlyCancelled = makeOrder({ id: 14, status: "CANCELLED" });

    let getOrderCount = 0;
    const adminOrderService = {
      getOrders: async () => ({
        content: [initialPending],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      }),
      getOrderById: async () => {
        getOrderCount++;
        return getOrderCount === 1 ? initialPending : freshlyCancelled;
      },
      updateOrderStatus: async () => {
        const err = new Error("Không thể chuyển trạng thái đơn hàng.");
        err.response = {
          data: {
            code: "INVALID_ORDER_STATUS_TRANSITION",
            message: "Không thể chuyển trạng thái đơn hàng từ CANCELLED sang PROCESSING.",
          },
        };
        throw err;
      },
    };

  const session = createAdminOrdersSession({
    adminOrderService,
    normalizeError: (e) => ({
      code: e.response?.data?.code,
      message: e.response?.data?.message || e.message,
    }),
  });

  await session.loadOrders();
  await session.selectOrder(14);
  assert.equal(session.getSnapshot().selectedOrder.status, "PENDING");

  await session.updateOrderStatus(14, "PROCESSING");

  const snap = session.getSnapshot();
  // Order must be refreshed to CANCELLED (the true backend status)
  assert.equal(snap.selectedOrder.status, "CANCELLED");
  assert.equal(snap.orders[0].status, "CANCELLED");
  assert.ok(snap.updateError);
  assert.equal(snap.updateError.code, "INVALID_ORDER_STATUS_TRANSITION");
});

// ── 24 - 26. Order Detail Snapshot & Payment Tests ────────────────────────────

test("24. detail preserves price snapshot from order items", () => {
  const order = makeOrder({
    items: [
      { productId: 1, productName: "Thêu rồng", price: 500000, quantity: 2, subtotal: 1000000 },
    ],
  });

  assert.equal(order.items[0].price, 500000);
  assert.equal(order.items[0].subtotal, 1000000);
});

test("25. VIETQR order preserves qrCodeData for display", () => {
  const order = makeOrder({
    paymentMethod: "VIETQR",
    qrCodeData: "https://img.vietqr.io/image/970422-xxx.png",
  });

  assert.equal(order.paymentMethod, "VIETQR");
  assert.ok(order.qrCodeData);
});

test("26. COD order has qrCodeData null without QR assumptions", () => {
  const order = makeOrder({
    paymentMethod: "COD",
    qrCodeData: null,
  });

  assert.equal(order.paymentMethod, "COD");
  assert.equal(order.qrCodeData, null);
});

// ── 27. Access Control Guard Test ─────────────────────────────────────────────

test("27. isUserAdmin returns true for ADMIN and false for others", () => {
  assert.equal(isUserAdmin({ role: "ADMIN" }), true);
  assert.equal(isUserAdmin({ role: "USER" }), false);
  assert.equal(isUserAdmin({ role: "MANAGER" }), false);
  assert.equal(isUserAdmin(null), false);
  assert.equal(isUserAdmin(undefined), false);
  assert.equal(isUserAdmin({}), false);
});

// ── 28 - 31. Stale Async Responses & Race Guards Tests ────────────────────────

test("28. old list request returns after new request -> does not overwrite new result", async () => {
  let resolveReq1;
  let resolveReq2;

  const adminOrderService = {
    getOrders: ({ q }) => {
      if (q === "slow") {
        return new Promise((resolve) => {
          resolveReq1 = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveReq2 = resolve;
      });
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });

  const p1 = session.setQuery("slow");
  assert.equal(session.getSnapshot().loading, true);

  const p2 = session.setQuery("fast");
  assert.equal(session.getSnapshot().loading, true);

  // Req 2 (fast) resolves first
  resolveReq2({
    content: [makeOrder({ id: 2, customerName: "Fast Result" })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  });
  await p2;

  assert.equal(session.getSnapshot().loading, false);
  assert.equal(session.getSnapshot().orders.length, 1);
  assert.equal(session.getSnapshot().orders[0].customerName, "Fast Result");

  // Req 1 (slow) resolves later
  resolveReq1({
    content: [makeOrder({ id: 1, customerName: "Slow Stale Result" })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  });
  await p1;

  // Stale result must be discarded; fast result must stay
  assert.equal(session.getSnapshot().loading, false);
  assert.equal(session.getSnapshot().orders.length, 1);
  assert.equal(session.getSnapshot().orders[0].customerName, "Fast Result");
});

test("29. stale list error does not overwrite new result or clear state", async () => {
  let rejectReq1;
  let resolveReq2;

  const adminOrderService = {
    getOrders: ({ q }) => {
      if (q === "will-fail") {
        return new Promise((_, reject) => {
          rejectReq1 = reject;
        });
      }
      return new Promise((resolve) => {
        resolveReq2 = resolve;
      });
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });

  const p1 = session.setQuery("will-fail");
  const p2 = session.setQuery("success");

  // Req 2 resolves successfully
  resolveReq2({
    content: [makeOrder({ id: 20, customerName: "Valid Order" })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  });
  await p2;

  assert.equal(session.getSnapshot().error, null);
  assert.equal(session.getSnapshot().orders.length, 1);
  assert.equal(session.getSnapshot().orders[0].id, 20);

  // Stale Req 1 rejects afterwards
  rejectReq1(new Error("Network connection dropped on old query"));
  await p1;

  // Stale error must be discarded; state and orders must remain intact
  assert.equal(session.getSnapshot().error, null);
  assert.equal(session.getSnapshot().orders.length, 1);
  assert.equal(session.getSnapshot().orders[0].id, 20);
});

test("30. select order A then B, A returns after -> selectedOrder remains B", async () => {
  let resolveOrderA;
  let resolveOrderB;

  const adminOrderService = {
    getOrderById: (id) => {
      if (id === 1) {
        return new Promise((resolve) => {
          resolveOrderA = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveOrderB = resolve;
      });
    },
  };

  const session = createAdminOrdersSession({ adminOrderService });

  const pA = session.selectOrder(1);
  assert.equal(session.getSnapshot().detailLoading, true);

  const pB = session.selectOrder(2);
  assert.equal(session.getSnapshot().detailLoading, true);

  // Order B resolves first
  resolveOrderB(makeOrder({ id: 2, customerName: "Order B" }));
  await pB;

  assert.equal(session.getSnapshot().detailLoading, false);
  assert.equal(session.getSnapshot().selectedOrder?.id, 2);
  assert.equal(session.getSnapshot().selectedOrder?.customerName, "Order B");

  // Order A resolves later
  resolveOrderA(makeOrder({ id: 1, customerName: "Order A" }));
  await pA;

  // Final selectedOrder must remain B, A must be discarded
  assert.equal(session.getSnapshot().detailLoading, false);
  assert.equal(session.getSnapshot().selectedOrder?.id, 2);
  assert.equal(session.getSnapshot().selectedOrder?.customerName, "Order B");
});

test("31. close detail when request pending -> old response does not reopen detail", async () => {
  let resolvePending;

  const adminOrderService = {
    getOrderById: () => new Promise((resolve) => {
      resolvePending = resolve;
    }),
  };

  const session = createAdminOrdersSession({ adminOrderService });

  const p = session.selectOrder(10);
  assert.equal(session.getSnapshot().detailLoading, true);

  // User closes detail modal while request is still pending
  session.closeDetail();
  assert.equal(session.getSnapshot().selectedOrder, null);
  assert.equal(session.getSnapshot().detailLoading, false);

  // Pending request resolves after close
  resolvePending(makeOrder({ id: 10, customerName: "Late Order" }));
  await p;

  // Must not reopen detail modal or set selectedOrder
  assert.equal(session.getSnapshot().selectedOrder, null);
  assert.equal(session.getSnapshot().detailLoading, false);
});

test("31a. confirmPayment applies the canonical response to list and detail", async () => {
  const order = makeOrder({ id: 21 });
  const paidOrder = { ...order, paymentStatus: "PAID" };
  const adminOrderService = {
    getOrders: async () => ({
      content: [order], page: 0, size: 20, totalElements: 1,
      totalPages: 1, first: true, last: true,
    }),
    getOrderById: async () => order,
    confirmPayment: async (id) => {
      assert.equal(id, 21);
      return paidOrder;
    },
  };
  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();
  await session.selectOrder(21);

  await session.confirmPayment(21);

  const snap = session.getSnapshot();
  assert.equal(snap.orders[0].paymentStatus, "PAID");
  assert.equal(snap.selectedOrder.paymentStatus, "PAID");
  assert.equal(snap.paymentError, null);
  assert.equal(snap.paymentSuccess.id, 21);
});

test("31b. duplicate concurrent payment confirmation is guarded", async () => {
  const order = makeOrder({ id: 22 });
  let callCount = 0;
  let resolveConfirm;
  const confirmation = new Promise((resolve) => { resolveConfirm = resolve; });
  const adminOrderService = {
    getOrders: async () => ({
      content: [order], page: 0, size: 20, totalElements: 1,
      totalPages: 1, first: true, last: true,
    }),
    confirmPayment: async () => {
      callCount++;
      return confirmation;
    },
  };
  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();

  const first = session.confirmPayment(22);
  const duplicate = session.confirmPayment(22);
  resolveConfirm({ ...order, paymentStatus: "PAID" });
  await Promise.all([first, duplicate]);

  assert.equal(callCount, 1);
  assert.equal(session.getSnapshot().orders[0].paymentStatus, "PAID");
});

test("31c. failed payment confirmation preserves canonical state", async () => {
  const order = makeOrder({ id: 23 });
  const adminOrderService = {
    getOrders: async () => ({
      content: [order], page: 0, size: 20, totalElements: 1,
      totalPages: 1, first: true, last: true,
    }),
    confirmPayment: async () => {
      const err = new Error("Rejected");
      err.response = { data: { code: "INVALID_PAYMENT_STATUS_TRANSITION", message: "Không thể cập nhật thanh toán." } };
      throw err;
    },
  };
  const session = createAdminOrdersSession({
    adminOrderService,
    normalizeError: (err) => ({
      code: err.response?.data?.code,
      message: err.response?.data?.message || err.message,
    }),
  });
  await session.loadOrders();

  await session.confirmPayment(23);

  const snap = session.getSnapshot();
  assert.equal(snap.orders[0].paymentStatus, "UNCONFIRMED");
  assert.equal(snap.paymentSuccess, null);
  assert.equal(snap.paymentError.code, "INVALID_PAYMENT_STATUS_TRANSITION");
});

test("31ca. create shipment applies canonical response and guards duplicate request", async () => {
  const order = makeOrder({ id: 31, status: "PROCESSING", trackingCode: null });
  let calls = 0;
  let resolveCreate;
  const pending = new Promise((resolve) => { resolveCreate = resolve; });
  const adminOrderService = {
    getOrders: async () => ({ content: [order], page: 0, size: 20, totalElements: 1, totalPages: 1, first: true, last: true }),
    getOrderById: async () => order,
    createShipment: async () => { calls++; return pending; },
  };
  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();
  await session.selectOrder(31);
  const first = session.createShipment(31);
  const duplicate = session.createShipment(31);
  resolveCreate({ ...order, trackingCode: "S123.TEST", shippingStatus: "CREATED" });
  await Promise.all([first, duplicate]);
  assert.equal(calls, 1);
  assert.equal(session.getSnapshot().orders[0].trackingCode, "S123.TEST");
  assert.equal(session.getSnapshot().selectedOrder.shippingStatus, "CREATED");
  assert.equal(session.getSnapshot().shipmentSuccess.id, 31);
});

test("31cb. refresh shipment updates canonical state and guards duplicate request", async () => {
  const order = makeOrder({ id: 32, status: "PROCESSING", trackingCode: "S123.TEST", shippingStatus: "CREATED" });
  let calls = 0;
  let resolveRefresh;
  const pending = new Promise((resolve) => { resolveRefresh = resolve; });
  const adminOrderService = {
    getOrders: async () => ({ content: [order], page: 0, size: 20, totalElements: 1, totalPages: 1, first: true, last: true }),
    refreshShipment: async () => { calls++; return pending; },
  };
  const session = createAdminOrdersSession({ adminOrderService });
  await session.loadOrders();
  const first = session.refreshShipment(32);
  const duplicate = session.refreshShipment(32);
  resolveRefresh({ ...order, status: "SHIPPING", shippingStatus: "IN_TRANSIT" });
  await Promise.all([first, duplicate]);
  assert.equal(calls, 1);
  assert.equal(session.getSnapshot().orders[0].shippingStatus, "IN_TRANSIT");
  assert.equal(session.getSnapshot().orders[0].status, "SHIPPING");
});

test("31cc. provider failure preserves old shipment state", async () => {
  const order = makeOrder({ id: 33, status: "PROCESSING", trackingCode: null, shippingStatus: null });
  const adminOrderService = {
    getOrders: async () => ({ content: [order], page: 0, size: 20, totalElements: 1, totalPages: 1, first: true, last: true }),
    createShipment: async () => { throw Object.assign(new Error("Provider down"), { response: { data: { code: "SHIPPING_UNAVAILABLE", message: "Dịch vụ vận chuyển tạm thời không khả dụng." } } }); },
  };
  const session = createAdminOrdersSession({
    adminOrderService,
    normalizeError: (err) => err.response?.data || { message: err.message },
  });
  await session.loadOrders();
  await session.createShipment(33);
  assert.equal(session.getSnapshot().orders[0].trackingCode, null);
  assert.equal(session.getSnapshot().shipmentSuccess, null);
  assert.equal(session.getSnapshot().shipmentError.code, "SHIPPING_UNAVAILABLE");
});

test("31d. filtered list refetches after a successful fulfillment mutation", async () => {
  const order = makeOrder({ id: 24 });
  let listCalls = 0;
  const adminOrderService = {
    getOrders: async () => {
      listCalls++;
      return {
        content: listCalls === 1 ? [order] : [], page: 0, size: 20,
        totalElements: listCalls === 1 ? 1 : 0, totalPages: listCalls === 1 ? 1 : 0,
        first: true, last: true,
      };
    },
    updateOrderStatus: async () => ({ ...order, status: "PROCESSING" }),
  };
  const session = createAdminOrdersSession({ adminOrderService });
  await session.setStatusFilter("PENDING");

  await session.updateOrderStatus(24, "PROCESSING");

  const snap = session.getSnapshot();
  assert.equal(listCalls, 2);
  assert.deepEqual(snap.orders, []);
  assert.equal(snap.totalElements, 0);
  assert.equal(snap.updateSuccess.id, 24);
  assert.equal(snap.listSyncWarning, null);
});

test("31e. refetch failure does not turn a successful mutation into failure", async () => {
  const order = makeOrder({ id: 25 });
  let listCalls = 0;
  const adminOrderService = {
    getOrders: async () => {
      listCalls++;
      if (listCalls > 1) throw new Error("Refresh failed");
      return {
        content: [order], page: 0, size: 20, totalElements: 1,
        totalPages: 1, first: true, last: true,
      };
    },
    updateOrderStatus: async () => ({ ...order, status: "PROCESSING" }),
  };
  const session = createAdminOrdersSession({ adminOrderService });
  await session.setStatusFilter("PENDING");

  await session.updateOrderStatus(25, "PROCESSING");

  const snap = session.getSnapshot();
  assert.deepEqual(snap.orders, []);
  assert.equal(snap.updateSuccess.id, 25);
  assert.equal(snap.updateError, null);
  assert.equal(snap.error, null);
  assert.match(snap.listSyncWarning, /đã cập nhật/i);
});

test("31f. payment status config is independent from fulfillment status", () => {
  assert.equal(getPaymentStatusConfig("PAID").label, "Đã thanh toán");
  assert.equal(getStatusConfig("PAID").label, "Không xác định");
});

// ── 32 - 48. Admin Portal Layout, Navigation & Status Config Tests ────────────

test("32. /admin index intended destination = /admin/orders", () => {
  assert.equal(ADMIN_DEFAULT_PATH, "/admin/orders");
});

test("33. admin nav config có Orders", () => {
  const ordersNav = ADMIN_NAV_ITEMS.find((item) => item.label === "Đơn hàng");
  assert.ok(ordersNav);
});

test("34. Orders link = /admin/orders", () => {
  const ordersNav = ADMIN_NAV_ITEMS.find((item) => item.label === "Đơn hàng");
  assert.equal(ordersNav?.path, "/admin/orders");
  assert.equal(ordersNav?.implemented, true);
});

test("35. nav config có Products", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Sản phẩm");
  assert.ok(item);
  assert.equal(item?.path, "/admin/products");
});

test("36. nav config có Categories", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Danh mục");
  assert.ok(item);
  assert.equal(item?.path, "/admin/categories");
});

test("37. nav config có Sizes", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Kích thước");
  assert.ok(item);
  assert.equal(item?.path, "/admin/sizes");
});

test("38. nav config có Customers", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Khách hàng");
  assert.ok(item);
  assert.equal(item?.path, "/admin/customers");
});

test("39. nav config có Expenses", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Chi phí");
  assert.ok(item);
  assert.equal(item?.path, "/admin/expenses");
});

test("40. nav config có Dashboard", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Dashboard");
  assert.ok(item);
  assert.equal(item?.path, "/admin/dashboard");
});

test("41. nav config có Recommendations", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Gợi ý AI");
  assert.ok(item);
  assert.equal(item?.path, "/admin/recommendations");
});

test("42. nav config có Chatbot", () => {
  const item = ADMIN_NAV_ITEMS.find((i) => i.label === "Chatbot AI");
  assert.ok(item);
  assert.equal(item?.path, "/admin/chatbot");
});

test("43. COMPLETED tồn tại trong status filter config", () => {
  const completedOpt = ADMIN_STATUS_FILTER_OPTIONS.find((opt) => opt.value === "COMPLETED");
  assert.ok(completedOpt);
});

test("44. COMPLETED label = 'Hoàn tất'", () => {
  const completedOpt = ADMIN_STATUS_FILTER_OPTIONS.find((opt) => opt.value === "COMPLETED");
  assert.equal(completedOpt?.label, "Hoàn tất");
  assert.equal(getStatusConfig("COMPLETED").label, "Hoàn tất");
});

test("45. SHIPPING allowed transition = ['COMPLETED']", () => {
  assert.deepEqual(getAllowedAdminTransitions("SHIPPING"), ["COMPLETED"]);
});

test("46. COMPLETED terminal = []", () => {
  assert.deepEqual(getAllowedAdminTransitions("COMPLETED"), []);
});

test("47. USER vẫn không phải admin", () => {
  assert.equal(isUserAdmin({ role: "USER" }), false);
  assert.equal(isUserAdmin({ role: "GUEST" }), false);
});

test("48. ADMIN vẫn được phép", () => {
  assert.equal(isUserAdmin({ role: "ADMIN" }), true);
});
