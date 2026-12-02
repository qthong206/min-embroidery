import test from "node:test";
import assert from "node:assert/strict";
import { createAdminCustomerService } from "../src/services/createAdminCustomerService.js";
import { createAdminCustomersSession } from "../src/services/createAdminCustomersSession.js";
import {
  CUSTOMER_STATUS_CONFIG,
  CUSTOMER_STATUS_FILTER_OPTIONS,
  AUTH_PROVIDER_LABEL,
} from "../src/services/customerStatusConfig.js";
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
          content: [],
          page: 0,
          size: 20,
          totalElements: 0,
          totalPages: 0,
          first: true,
          last: true,
        },
      };
    },
    put: async (url, body) => {
      calls.push({ method: "PUT", url, body });
      return { data: { id: 1, ...body } };
    },
  };
}

function makeCustomer(overrides = {}) {
  return {
    id: 1,
    fullName: "Nguyễn Văn An",
    email: "an@min.test",
    phone: "0911223344",
    avatar: null,
    status: "ACTIVE",
    authProvider: "LOCAL",
    emailVerified: true,
    createdAt: "2026-09-18T10:00:00",
    orderCount: 3,
    completedOrderCount: 2,
    completedSpent: 450000.0,
    ...overrides,
  };
}

// ── 1 - 6. Admin Customer Service Tests ──────────────────────────────────────

test("1. getCustomers calls GET /admin/customers without duplicate /api", async () => {
  const mockApi = createMockApi();
  const service = createAdminCustomerService(mockApi);

  await service.getCustomers({ page: 2, size: 15 });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/admin/customers");
  assert.equal(mockApi.calls[0].config.params.page, 2);
  assert.equal(mockApi.calls[0].config.params.size, 15);
  assert.ok(!mockApi.calls[0].url.startsWith("/api/api"));
});

test("2. getCustomers sends q param when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminCustomerService(mockApi);

  await service.getCustomers({ q: "Nguyễn Văn" });

  assert.equal(mockApi.calls[0].config.params.q, "Nguyễn Văn");
});

test("3. getCustomers sends status param when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminCustomerService(mockApi);

  await service.getCustomers({ status: "DISABLED" });

  assert.equal(mockApi.calls[0].config.params.status, "DISABLED");
});

test("4. getCustomers omits blank q and blank status", async () => {
  const mockApi = createMockApi();
  const service = createAdminCustomerService(mockApi);

  await service.getCustomers({ q: "   ", status: "   " });

  assert.equal(mockApi.calls[0].config.params.q, undefined);
  assert.equal(mockApi.calls[0].config.params.status, undefined);
});

test("5. getCustomerById calls GET /admin/customers/:id", async () => {
  const mockApi = createMockApi();
  const service = createAdminCustomerService(mockApi);

  await service.getCustomerById(42);

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/admin/customers/42");
});

test("6. updateCustomerStatus calls PUT /admin/customers/:id/status with body", async () => {
  const mockApi = createMockApi();
  const service = createAdminCustomerService(mockApi);

  await service.updateCustomerStatus(42, "DISABLED");

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "PUT");
  assert.equal(mockApi.calls[0].url, "/admin/customers/42/status");
  assert.deepEqual(mockApi.calls[0].body, { status: "DISABLED" });
});

// ── 7 - 18. Admin Customer Session Tests ─────────────────────────────────────

test("7. session loadCustomers updates customers list and metadata", async () => {
  const mockService = {
    getCustomers: async () => ({
      content: [makeCustomer({ id: 10 }), makeCustomer({ id: 20 })],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      first: true,
      last: true,
    }),
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.loadCustomers();

  const state = session.getSnapshot();
  assert.equal(state.customers.length, 2);
  assert.equal(state.totalElements, 2);
  assert.equal(state.totalPages, 1);
  assert.equal(state.loading, false);
  assert.equal(state.error, null);
});

test("8. setQuery trims query, resets page to 0 and reloads", async () => {
  let calledParams = null;
  const mockService = {
    getCustomers: async (params) => {
      calledParams = params;
      return { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true };
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.setQuery("  Lan Hương  ");

  const state = session.getSnapshot();
  assert.equal(state.query, "Lan Hương");
  assert.equal(state.page, 0);
  assert.equal(calledParams.q, "Lan Hương");
});

test("9. setStatusFilter trims status, resets page to 0 and reloads", async () => {
  let calledParams = null;
  const mockService = {
    getCustomers: async (params) => {
      calledParams = params;
      return { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true };
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.setStatusFilter("  ACTIVE  ");

  const state = session.getSnapshot();
  assert.equal(state.statusFilter, "ACTIVE");
  assert.equal(state.page, 0);
  assert.equal(calledParams.status, "ACTIVE");
});

test("10. pagination navigation updates page and reloads", async () => {
  const mockService = {
    getCustomers: async ({ page }) => ({
      content: [makeCustomer({ id: page + 1 })],
      page,
      size: 20,
      totalElements: 40,
      totalPages: 2,
      first: page === 0,
      last: page === 1,
    }),
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.loadCustomers();
  assert.equal(session.getSnapshot().page, 0);

  await session.nextPage();
  assert.equal(session.getSnapshot().page, 1);
  assert.equal(session.getSnapshot().customers[0].id, 2);

  await session.prevPage();
  assert.equal(session.getSnapshot().page, 0);
});

test("11. stale list response guard ignores slower earlier response", async () => {
  let resolveReq1;
  let resolveReq2;

  const mockService = {
    getCustomers: ({ q }) => {
      if (q === "req1") {
        return new Promise((res) => {
          resolveReq1 = res;
        });
      }
      return new Promise((res) => {
        resolveReq2 = res;
      });
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });

  const p1 = session.setQuery("req1");
  const p2 = session.setQuery("req2");

  // Fast response 2 arrives first
  resolveReq2({
    content: [makeCustomer({ id: 2, fullName: "Customer Two" })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  });
  await p2;

  assert.equal(session.getSnapshot().customers[0].fullName, "Customer Two");

  // Slow response 1 arrives later
  resolveReq1({
    content: [makeCustomer({ id: 1, fullName: "Customer One" })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  });
  await p1;

  // State must remain Customer Two!
  assert.equal(session.getSnapshot().customers[0].fullName, "Customer Two");
});

test("12. stale list error guard ignores slower earlier error", async () => {
  let rejectReq1;
  let resolveReq2;

  const mockService = {
    getCustomers: ({ q }) => {
      if (q === "fail") {
        return new Promise((_, rej) => {
          rejectReq1 = rej;
        });
      }
      return new Promise((res) => {
        resolveReq2 = res;
      });
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });

  const p1 = session.setQuery("fail");
  const p2 = session.setQuery("ok");

  resolveReq2({
    content: [makeCustomer({ id: 100 })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  });
  await p2;

  assert.equal(session.getSnapshot().customers.length, 1);
  assert.equal(session.getSnapshot().error, null);

  // Slow error arrives later
  rejectReq1(new Error("Network timeout"));
  await p1;

  assert.equal(session.getSnapshot().customers.length, 1);
  assert.equal(session.getSnapshot().error, null);
});

test("13. selectCustomer loads detail and sets selectedCustomer", async () => {
  const detailData = {
    customer: makeCustomer({ id: 5, fullName: "Khách 5" }),
    addressCount: 3,
  };

  const mockService = {
    getCustomerById: async (id) => {
      assert.equal(id, 5);
      return detailData;
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.selectCustomer(5);

  const state = session.getSnapshot();
  assert.deepEqual(state.selectedCustomer, detailData);
  assert.equal(state.detailLoading, false);
  assert.equal(state.detailError, null);
});

test("14. stale detail response guard ignores slower earlier detail", async () => {
  let resolveDetail1;
  let resolveDetail2;

  const mockService = {
    getCustomerById: (id) => {
      if (id === 1) {
        return new Promise((res) => {
          resolveDetail1 = res;
        });
      }
      return new Promise((res) => {
        resolveDetail2 = res;
      });
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });

  const p1 = session.selectCustomer(1);
  const p2 = session.selectCustomer(2);

  resolveDetail2({ customer: makeCustomer({ id: 2 }), addressCount: 2 });
  await p2;

  assert.equal(session.getSnapshot().selectedCustomer.customer.id, 2);

  resolveDetail1({ customer: makeCustomer({ id: 1 }), addressCount: 1 });
  await p1;

  assert.equal(session.getSnapshot().selectedCustomer.customer.id, 2);
});

test("15. closeDetail invalidates pending detail request", async () => {
  let resolveDetail;
  const mockService = {
    getCustomerById: () => new Promise((res) => {
      resolveDetail = res;
    }),
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  const p = session.selectCustomer(99);

  assert.equal(session.getSnapshot().detailLoading, true);

  session.closeDetail();
  assert.equal(session.getSnapshot().detailLoading, false);
  assert.equal(session.getSnapshot().selectedCustomer, null);

  resolveDetail({ customer: makeCustomer({ id: 99 }), addressCount: 0 });
  await p;

  assert.equal(session.getSnapshot().selectedCustomer, null);
});

test("16. updateCustomerStatus canonical response replaces list item and detail", async () => {
  const initialCustomer = makeCustomer({ id: 7, status: "ACTIVE" });
  const updatedCustomer = makeCustomer({ id: 7, status: "DISABLED" });

  const mockService = {
    getCustomers: async () => ({
      content: [initialCustomer],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    }),
    getCustomerById: async () => ({
      customer: initialCustomer,
      addressCount: 1,
    }),
    updateCustomerStatus: async (id, status) => {
      assert.equal(id, 7);
      assert.equal(status, "DISABLED");
      return updatedCustomer;
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.loadCustomers();
  await session.selectCustomer(7);

  await session.updateCustomerStatus(7, "DISABLED");

  const state = session.getSnapshot();
  assert.equal(state.customers[0].status, "DISABLED");
  assert.equal(state.selectedCustomer.customer.status, "DISABLED");
  assert.equal(state.updatingId, null);
  assert.equal(state.successMessage, "Cập nhật trạng thái thành công.");
});

test("17. updateCustomerStatus failure preserves old state and sets updateError", async () => {
  const initialCustomer = makeCustomer({ id: 7, status: "ACTIVE" });

  const mockService = {
    getCustomers: async () => ({
      content: [initialCustomer],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    }),
    updateCustomerStatus: async () => {
      throw new Error("Không thể kết nối máy chủ");
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });
  await session.loadCustomers();

  await session.updateCustomerStatus(7, "DISABLED");

  const state = session.getSnapshot();
  assert.equal(state.customers[0].status, "ACTIVE");
  assert.equal(state.updatingId, null);
  assert.equal(state.updateError, "Không thể kết nối máy chủ");
});

test("18. duplicate updateCustomerStatus on same customer is blocked", async () => {
  let resolveUpdate;
  let callCount = 0;

  const mockService = {
    updateCustomerStatus: () => {
      callCount++;
      return new Promise((res) => {
        resolveUpdate = res;
      });
    },
  };

  const session = createAdminCustomersSession({ adminCustomerService: mockService });

  const p1 = session.updateCustomerStatus(1, "DISABLED");
  const p2 = session.updateCustomerStatus(1, "DISABLED"); // Duplicate concurrent call

  assert.equal(callCount, 1);

  resolveUpdate(makeCustomer({ id: 1, status: "DISABLED" }));
  await Promise.all([p1, p2]);

  assert.equal(callCount, 1);
});

// ── 19 - 22. Status Configuration, Labels & Privacy Tests ────────────────────

test("19. CUSTOMER_STATUS_CONFIG covers ACTIVE, DISABLED, and PENDING_VERIFICATION", () => {
  assert.ok(CUSTOMER_STATUS_CONFIG.ACTIVE);
  assert.equal(CUSTOMER_STATUS_CONFIG.ACTIVE.label, "Đang hoạt động");

  assert.ok(CUSTOMER_STATUS_CONFIG.DISABLED);
  assert.equal(CUSTOMER_STATUS_CONFIG.DISABLED.label, "Đã vô hiệu hóa");

  assert.ok(CUSTOMER_STATUS_CONFIG.PENDING_VERIFICATION);
  assert.equal(CUSTOMER_STATUS_CONFIG.PENDING_VERIFICATION.label, "Chờ xác minh");
});

test("20. CUSTOMER_STATUS_FILTER_OPTIONS contains all statuses and All option", () => {
  const values = CUSTOMER_STATUS_FILTER_OPTIONS.map((o) => o.value);
  assert.deepEqual(values, ["", "ACTIVE", "DISABLED", "PENDING_VERIFICATION"]);
});

test("21. AUTH_PROVIDER_LABEL covers LOCAL, GOOGLE, and PHONE", () => {
  assert.equal(AUTH_PROVIDER_LABEL.LOCAL, "Email & mật khẩu");
  assert.equal(AUTH_PROVIDER_LABEL.GOOGLE, "Google");
  assert.equal(AUTH_PROVIDER_LABEL.PHONE, "Số điện thoại");
});

test("22. Customer model excludes sensitive credentials", () => {
  const customer = makeCustomer();
  assert.equal(customer.passwordHash, undefined);
  assert.equal(customer.tokenVersion, undefined);
  assert.equal(customer.firebaseUid, undefined);
  assert.equal(customer.otp, undefined);
  assert.equal(customer.challengeToken, undefined);
});

// ── 23. Navigation Config Test ───────────────────────────────────────────────

test("23. /admin/customers is marked implemented: true in ADMIN_NAV_ITEMS", () => {
  const customerItem = ADMIN_NAV_ITEMS.find((item) => item.path === "/admin/customers");
  assert.ok(customerItem, "Customer navigation item must exist");
  assert.equal(customerItem.implemented, true);
});
