import test from "node:test";
import assert from "node:assert/strict";
import { createAdminExpenseService } from "../src/services/createAdminExpenseService.js";
import { createAdminExpensesSession } from "../src/services/createAdminExpensesSession.js";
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
          filteredTotalAmount: 0.0,
        },
      };
    },
    post: async (url, body) => {
      calls.push({ method: "POST", url, body });
      return { data: { id: 99, ...body } };
    },
    put: async (url, body) => {
      calls.push({ method: "PUT", url, body });
      return { data: { id: 1, ...body } };
    },
    delete: async (url) => {
      calls.push({ method: "DELETE", url });
      return { data: null };
    },
  };
}

function makeExpense(overrides = {}) {
  return {
    id: 1,
    name: "Chỉ thêu DMC",
    amount: 120000.0,
    date: "2026-03-15",
    note: "10 tép màu pastel",
    ...overrides,
  };
}

// ── 1 - 7. Admin Expense Service Tests ────────────────────────────────────────

test("1. getExpenses calls GET /admin/expenses without duplicate /api", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  await service.getExpenses({ page: 1, size: 10 });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/admin/expenses");
  assert.equal(mockApi.calls[0].config.params.page, 1);
  assert.equal(mockApi.calls[0].config.params.size, 10);
  assert.ok(!mockApi.calls[0].url.startsWith("/api/api"));
});

test("2. getExpenses sends q param when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  await service.getExpenses({ q: "Chỉ thêu" });

  assert.equal(mockApi.calls[0].config.params.q, "Chỉ thêu");
});

test("3. getExpenses sends from and to params when provided", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  await service.getExpenses({ from: "2026-01-01", to: "2026-03-31" });

  assert.equal(mockApi.calls[0].config.params.from, "2026-01-01");
  assert.equal(mockApi.calls[0].config.params.to, "2026-03-31");
});

test("4. getExpenses omits blank q, from, and to", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  await service.getExpenses({ q: "   ", from: "  ", to: "" });

  assert.equal(mockApi.calls[0].config.params.q, undefined);
  assert.equal(mockApi.calls[0].config.params.from, undefined);
  assert.equal(mockApi.calls[0].config.params.to, undefined);
});

test("5. getExpenseById calls GET /admin/expenses/{id}", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  await service.getExpenseById(42);

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/admin/expenses/42");
});

test("6. createExpense calls POST /admin/expenses with payload", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  const payload = { name: "Vải lanh", amount: 200000.0, date: "2026-03-10", note: "Khổ 1.5m" };
  const res = await service.createExpense(payload);

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "POST");
  assert.equal(mockApi.calls[0].url, "/admin/expenses");
  assert.deepEqual(mockApi.calls[0].body, payload);
  assert.equal(res.id, 99);
});

test("7. updateExpense and deleteExpense call PUT and DELETE with id", async () => {
  const mockApi = createMockApi();
  const service = createAdminExpenseService(mockApi);

  const payload = { name: "Vải lanh sửa", amount: 250000.0, date: "2026-03-11", note: "Khổ 2m" };
  await service.updateExpense(5, payload);
  await service.deleteExpense(5);

  assert.equal(mockApi.calls.length, 2);
  assert.equal(mockApi.calls[0].method, "PUT");
  assert.equal(mockApi.calls[0].url, "/admin/expenses/5");
  assert.deepEqual(mockApi.calls[0].body, payload);

  assert.equal(mockApi.calls[1].method, "DELETE");
  assert.equal(mockApi.calls[1].url, "/admin/expenses/5");
});

// ── 8 - 20. Admin Expenses Session Tests ──────────────────────────────────────

test("8. session starts with clean default state", () => {
  const service = createAdminExpenseService(createMockApi());
  const session = createAdminExpensesSession({ adminExpenseService: service });

  const snap = session.getSnapshot();
  assert.deepEqual(snap.expenses, []);
  assert.equal(snap.page, 0);
  assert.equal(snap.size, 20);
  assert.equal(snap.totalElements, 0);
  assert.equal(snap.totalPages, 0);
  assert.equal(snap.first, true);
  assert.equal(snap.last, true);
  assert.equal(snap.filteredTotalAmount, 0);
  assert.equal(snap.query, "");
  assert.equal(snap.fromDate, "");
  assert.equal(snap.toDate, "");
  assert.equal(snap.loading, false);
  assert.equal(snap.error, null);
  assert.equal(snap.saving, false);
  assert.equal(snap.saveError, null);
  assert.equal(snap.deletingId, null);
  assert.equal(snap.deleteError, null);
  assert.equal(snap.successMessage, null);
});

test("9. loadExpenses populates expenses, pagination, and filteredTotalAmount", async () => {
  const mockService = {
    getExpenses: async () => ({
      content: [makeExpense({ id: 1, amount: 150000.0 }), makeExpense({ id: 2, amount: 50000.0 })],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      first: true,
      last: true,
      filteredTotalAmount: 200000.0,
    }),
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  await session.loadExpenses();

  const snap = session.getSnapshot();
  assert.equal(snap.expenses.length, 2);
  assert.equal(snap.totalElements, 2);
  assert.equal(snap.filteredTotalAmount, 200000.0);
  assert.equal(snap.loading, false);
  assert.equal(snap.error, null);
});

test("10. loadExpenses handles API error cleanly", async () => {
  const mockService = {
    getExpenses: async () => {
      throw new Error("Network timeout");
    },
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  await session.loadExpenses();

  const snap = session.getSnapshot();
  assert.equal(snap.loading, false);
  assert.equal(snap.error, "Network timeout");
  assert.deepEqual(snap.expenses, []);
});

test("11. loadExpenses guards against stale out-of-order responses", async () => {
  let slowResolve;
  const slowPromise = new Promise((resolve) => {
    slowResolve = resolve;
  });

  const mockService = {
    getExpenses: async ({ q }) => {
      if (q === "slow") {
        await slowPromise;
        return {
          content: [makeExpense({ id: 10, name: "Slow item" })],
          page: 0,
          totalElements: 1,
          totalPages: 1,
          filteredTotalAmount: 100.0,
        };
      }
      return {
        content: [makeExpense({ id: 20, name: "Fast item" })],
        page: 0,
        totalElements: 1,
        totalPages: 1,
        filteredTotalAmount: 200.0,
      };
    },
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });

  const p1 = session.setQuery("slow");
  const p2 = session.setQuery("fast");

  await p2;
  slowResolve();
  await p1;

  const snap = session.getSnapshot();
  // Must keep "fast" results, discarding the stale "slow" result
  assert.equal(snap.expenses.length, 1);
  assert.equal(snap.expenses[0].id, 20);
  assert.equal(snap.filteredTotalAmount, 200.0);
});

test("12. setQuery, setDateRange, setFromDate, and setToDate reset page to 0", async () => {
  let capturedParams = [];
  const mockService = {
    getExpenses: async (params) => {
      capturedParams.push(params);
      return { content: [], page: params.page, totalPages: 1 };
    },
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });

  await session.goToPage(3);
  await session.setQuery("chỉ");
  assert.equal(session.getSnapshot().page, 0);
  assert.equal(capturedParams[capturedParams.length - 1].q, "chỉ");

  await session.goToPage(2);
  await session.setDateRange({ from: "2026-02-01", to: "2026-02-28" });
  assert.equal(session.getSnapshot().page, 0);
  assert.equal(capturedParams[capturedParams.length - 1].from, "2026-02-01");
  assert.equal(capturedParams[capturedParams.length - 1].to, "2026-02-28");

  await session.goToPage(1);
  await session.setFromDate("2026-03-01");
  assert.equal(session.getSnapshot().page, 0);
  assert.equal(capturedParams[capturedParams.length - 1].from, "2026-03-01");

  await session.goToPage(2);
  await session.setToDate("2026-03-31");
  assert.equal(session.getSnapshot().page, 0);
  assert.equal(capturedParams[capturedParams.length - 1].to, "2026-03-31");
});

test("13. pagination controls: goToPage, nextPage, prevPage bounds checking", async () => {
  const mockService = {
    getExpenses: async ({ page }) => ({
      content: [],
      page,
      totalPages: 3,
      totalElements: 50,
      first: page === 0,
      last: page === 2,
    }),
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  await session.loadExpenses();

  await session.nextPage();
  assert.equal(session.getSnapshot().page, 1);

  await session.nextPage();
  assert.equal(session.getSnapshot().page, 2);

  // At last page, nextPage is a no-op
  await session.nextPage();
  assert.equal(session.getSnapshot().page, 2);

  await session.prevPage();
  assert.equal(session.getSnapshot().page, 1);

  await session.prevPage();
  assert.equal(session.getSnapshot().page, 0);

  // At first page, prevPage is a no-op
  await session.prevPage();
  assert.equal(session.getSnapshot().page, 0);

  // Invalid page bounds
  await session.goToPage(-5);
  assert.equal(session.getSnapshot().page, 0);
  await session.goToPage(999);
  assert.equal(session.getSnapshot().page, 0);
});

test("14. createExpense succeeds, sets successMessage, and reloads list", async () => {
  let reloaded = false;
  const mockService = {
    createExpense: async (data) => ({ id: 55, ...data }),
    getExpenses: async () => {
      reloaded = true;
      return { content: [makeExpense({ id: 55 })], totalElements: 1, totalPages: 1 };
    },
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  const payload = { name: "Kim thêu", amount: 30000.0, date: "2026-03-10", note: null };
  const res = await session.createExpense(payload);

  assert.ok(res);
  assert.equal(res.id, 55);
  assert.ok(reloaded);
  assert.equal(session.getSnapshot().saving, false);
  assert.equal(session.getSnapshot().successMessage, "Thêm khoản chi thành công.");
});

test("15. createExpense in-flight guard prevents duplicate submission", async () => {
  let createCalls = 0;
  let slowResolve;
  const slowPromise = new Promise((resolve) => {
    slowResolve = resolve;
  });

  const mockService = {
    createExpense: async () => {
      createCalls++;
      await slowPromise;
      return { id: 1 };
    },
    getExpenses: async () => ({ content: [] }),
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });

  const p1 = session.createExpense({ name: "A", amount: 100, date: "2026-03-01" });
  assert.equal(session.getSnapshot().saving, true);

  // Second concurrent call
  const p2 = session.createExpense({ name: "B", amount: 200, date: "2026-03-01" });
  const r2 = await p2;
  assert.equal(r2, false);
  assert.equal(createCalls, 1);

  slowResolve();
  await p1;
  assert.equal(session.getSnapshot().saving, false);
});

test("16. createExpense error sets saveError and clears saving", async () => {
  const mockService = {
    createExpense: async () => {
      const err = new Error("Tên khoản chi không được để trống.");
      err.response = { data: { code: "INVALID_EXPENSE_DATA", message: "Tên khoản chi không được để trống." } };
      throw err;
    },
    getExpenses: async () => ({ content: [] }),
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  const res = await session.createExpense({ name: "", amount: 100, date: "2026-03-01" });

  assert.equal(res, false);
  const snap = session.getSnapshot();
  assert.equal(snap.saving, false);
  assert.equal(snap.saveError, "Tên khoản chi không được để trống.");
});

test("17. updateExpense updates expense and reloads list", async () => {
  let reloaded = false;
  const mockService = {
    updateExpense: async (id, data) => ({ id, ...data }),
    getExpenses: async () => {
      reloaded = true;
      return { content: [], totalElements: 1, totalPages: 1 };
    },
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  const res = await session.updateExpense(10, { name: "Vải sửa", amount: 180000.0, date: "2026-03-12" });

  assert.ok(res);
  assert.equal(res.id, 10);
  assert.ok(reloaded);
  assert.equal(session.getSnapshot().saving, false);
  assert.equal(session.getSnapshot().successMessage, "Cập nhật khoản chi thành công.");
});

test("18. deleteExpense guards against concurrent delete and reloads", async () => {
  let deleteCalls = 0;
  let slowResolve;
  const slowPromise = new Promise((resolve) => {
    slowResolve = resolve;
  });

  const mockService = {
    deleteExpense: async () => {
      deleteCalls++;
      await slowPromise;
    },
    getExpenses: async () => ({ content: [] }),
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });

  const p1 = session.deleteExpense(42);
  assert.equal(session.getSnapshot().deletingId, 42);

  // Second delete on same id is guarded
  const p2 = session.deleteExpense(42);
  const r2 = await p2;
  assert.equal(r2, false);
  assert.equal(deleteCalls, 1);

  slowResolve();
  await p1;
  assert.equal(session.getSnapshot().deletingId, null);
  assert.equal(session.getSnapshot().successMessage, "Xóa khoản chi thành công.");
});

test("19. deleteExpense failure sets deleteError and resets deletingId", async () => {
  const mockService = {
    deleteExpense: async () => {
      const err = new Error("Không tìm thấy khoản chi.");
      err.response = { data: { code: "EXPENSE_NOT_FOUND", message: "Không tìm thấy khoản chi." } };
      throw err;
    },
    getExpenses: async () => ({ content: [] }),
  };

  const session = createAdminExpensesSession({ adminExpenseService: mockService });
  const res = await session.deleteExpense(999);

  assert.equal(res, false);
  const snap = session.getSnapshot();
  assert.equal(snap.deletingId, null);
  assert.equal(snap.deleteError, "Không tìm thấy khoản chi.");
});

test("20. adminNavConfig defines /admin/expenses with implemented: true", () => {
  const expenseItem = ADMIN_NAV_ITEMS.find((item) => item.path === "/admin/expenses");
  assert.ok(expenseItem, "Expense nav item should exist");
  assert.equal(expenseItem.implemented, true, "Expense item must be marked implemented: true");
  assert.equal(expenseItem.label, "Chi phí");
  assert.equal(expenseItem.icon, "expenses");
});
