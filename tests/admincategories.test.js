import test from "node:test";
import assert from "node:assert/strict";
import { createAdminCategoryService } from "../src/services/createAdminCategoryService.js";
import { createAdminCategoriesSession } from "../src/services/createAdminCategoriesSession.js";
import { buildCategoryTree, getDescendantIds } from "../src/services/categoryTreeHelper.js";
import { ADMIN_NAV_ITEMS } from "../src/services/adminNavConfig.js";

// ── Mock Helpers ─────────────────────────────────────────────────────────────

function createMockApi() {
  const calls = [];
  return {
    calls,
    get: async (url, config) => {
      calls.push({ method: "GET", url, config });
      return { data: [] };
    },
    post: async (url, body) => {
      calls.push({ method: "POST", url, body });
      return { data: { id: 100, ...body } };
    },
    put: async (url, body) => {
      calls.push({ method: "PUT", url, body });
      return { data: { id: 100, ...body } };
    },
    delete: async (url) => {
      calls.push({ method: "DELETE", url });
      return { data: null };
    },
  };
}

function makeCategory(overrides = {}) {
  return {
    id: 1,
    name: "Tranh thêu",
    description: "Các mẫu tranh thêu tay nghệ thuật",
    productType: "TRANH",
    trongLuongMacDinh: 500,
    isNew: false,
    parentId: null,
    parentName: null,
    ...overrides,
  };
}

// ── 1 - 5. Admin Category Service Tests ───────────────────────────────────────

test("1. getCategories calls GET /categories", async () => {
  const mockApi = createMockApi();
  const service = createAdminCategoryService(mockApi);

  await service.getCategories();
  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/categories");
});

test("2. getCategoryById calls GET /categories/{id}", async () => {
  const mockApi = createMockApi();
  const service = createAdminCategoryService(mockApi);

  await service.getCategoryById(42);
  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/categories/42");
});

test("3. createCategory calls POST /categories with sanitized payload", async () => {
  const mockApi = createMockApi();
  const service = createAdminCategoryService(mockApi);

  await service.createCategory({
    name: "  Tranh thêu tay  ",
    description: "  Mô tả tranh  ",
    productType: "TRANH",
    trongLuongMacDinh: "600",
    isNew: true,
    parentId: "5",
  });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "POST");
  assert.equal(mockApi.calls[0].url, "/categories");
  assert.deepEqual(mockApi.calls[0].body, {
    name: "Tranh thêu tay",
    description: "Mô tả tranh",
    productType: "TRANH",
    trongLuongMacDinh: 600,
    isNew: true,
    parentId: 5,
  });
});

test("4. updateCategory calls PUT /categories/{id} with sanitized payload", async () => {
  const mockApi = createMockApi();
  const service = createAdminCategoryService(mockApi);

  await service.updateCategory(10, {
    name: "Đồng hồ thêu",
    description: "",
    productType: "DONG_HO",
    trongLuongMacDinh: null,
    isNew: false,
    parentId: "",
  });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "PUT");
  assert.equal(mockApi.calls[0].url, "/categories/10");
  assert.deepEqual(mockApi.calls[0].body, {
    name: "Đồng hồ thêu",
    description: "",
    productType: "DONG_HO",
    trongLuongMacDinh: 500, // defaults to 500
    isNew: false,
    parentId: null,
  });
});

test("5. deleteCategory calls DELETE /categories/{id}", async () => {
  const mockApi = createMockApi();
  const service = createAdminCategoryService(mockApi);

  await service.deleteCategory(15);
  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "DELETE");
  assert.equal(mockApi.calls[0].url, "/categories/15");
});

// ── 6 - 10. Category Tree Helper Tests ───────────────────────────────────────

test("6. buildCategoryTree flattens multi-level categories with indent and level", () => {
  const raw = [
    makeCategory({ id: 1, name: "Tranh", parentId: null }),
    makeCategory({ id: 2, name: "Tranh phong cảnh", parentId: 1 }),
    makeCategory({ id: 3, name: "Tranh phong cảnh mùa thu", parentId: 2 }),
    makeCategory({ id: 4, name: "Đồng hồ", parentId: null }),
  ];

  const tree = buildCategoryTree(raw);
  assert.equal(tree.length, 4);

  assert.equal(tree[0].id, 1);
  assert.equal(tree[0].level, 0);
  assert.equal(tree[0].displayName, "Tranh");

  assert.equal(tree[1].id, 2);
  assert.equal(tree[1].level, 1);
  assert.ok(tree[1].displayName.includes("└─ Tranh phong cảnh"));

  assert.equal(tree[2].id, 3);
  assert.equal(tree[2].level, 2);
  assert.ok(tree[2].displayName.includes("└─ Tranh phong cảnh mùa thu"));

  assert.equal(tree[3].id, 4);
  assert.equal(tree[3].level, 0);
  assert.equal(tree[3].displayName, "Đồng hồ");
});

test("7. buildCategoryTree handles orphan categories whose parent does not exist", () => {
  const raw = [
    makeCategory({ id: 10, name: "Mục mồ côi", parentId: 999 }),
    makeCategory({ id: 20, name: "Mục con của mồ côi", parentId: 10 }),
  ];

  const tree = buildCategoryTree(raw);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].id, 10);
  assert.equal(tree[0].level, 0);
  assert.equal(tree[1].id, 20);
  assert.equal(tree[1].level, 1);
});

test("8. buildCategoryTree prevents infinite recursion on circular parent links", () => {
  const raw = [
    makeCategory({ id: 1, name: "A", parentId: 2 }),
    makeCategory({ id: 2, name: "B", parentId: 1 }),
  ];

  const tree = buildCategoryTree(raw);
  assert.equal(tree.length, 2);
});

test("9. getDescendantIds finds all direct and indirect child IDs", () => {
  const raw = [
    makeCategory({ id: 1, parentId: null }),
    makeCategory({ id: 2, parentId: 1 }),
    makeCategory({ id: 3, parentId: 2 }),
    makeCategory({ id: 4, parentId: 3 }),
    makeCategory({ id: 5, parentId: 1 }),
    makeCategory({ id: 6, parentId: null }),
  ];

  const descendants1 = getDescendantIds(1, raw);
  assert.deepEqual(Array.from(descendants1).sort((a, b) => a - b), [2, 3, 4, 5]);

  const descendants2 = getDescendantIds(2, raw);
  assert.deepEqual(Array.from(descendants2).sort((a, b) => a - b), [3, 4]);

  const descendants4 = getDescendantIds(4, raw);
  assert.equal(descendants4.size, 0);
});

test("10. getDescendantIds returns empty set for non-existent or null category", () => {
  const raw = [makeCategory({ id: 1, parentId: null })];
  assert.equal(getDescendantIds(null, raw).size, 0);
  assert.equal(getDescendantIds(999, raw).size, 0);
});

// ── 11 - 20. Admin Categories Session Lifecycle & CRUD Tests ────────────────

test("11. loadCategories populates categories and hierarchicalCategories", async () => {
  const mockService = {
    getCategories: async () => [
      makeCategory({ id: 1, name: "Tranh", parentId: null }),
      makeCategory({ id: 2, name: "Tranh cưới", parentId: 1 }),
    ],
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  await session.loadCategories();

  const state = session.getSnapshot();
  assert.equal(state.loading, false);
  assert.equal(state.error, null);
  assert.equal(state.categories.length, 2);
  assert.equal(state.hierarchicalCategories.length, 2);
  assert.equal(state.hierarchicalCategories[0].name, "Tranh");
  assert.equal(state.hierarchicalCategories[1].name, "Tranh cưới");
  assert.equal(state.hierarchicalCategories[1].level, 1);
});

test("12. loadCategories records error state on fetch failure", async () => {
  const mockService = {
    getCategories: async () => {
      throw new Error("Mất kết nối mạng.");
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  await session.loadCategories();

  const state = session.getSnapshot();
  assert.equal(state.loading, false);
  assert.equal(state.error, "Mất kết nối mạng.");
  assert.equal(state.categories.length, 0);
});

test("13. openCreate and closeModal toggle modal state correctly", () => {
  const session = createAdminCategoriesSession({ adminCategoryService: {} });

  session.openCreate();
  let state = session.getSnapshot();
  assert.equal(state.isModalOpen, true);
  assert.equal(state.isEdit, false);
  assert.equal(state.editingCategory, null);

  session.closeModal();
  state = session.getSnapshot();
  assert.equal(state.isModalOpen, false);
  assert.equal(state.editingCategory, null);
});

test("14. openEdit populates editingCategory and isEdit: true", () => {
  const session = createAdminCategoriesSession({ adminCategoryService: {} });
  const cat = makeCategory({ id: 7, name: "Thiệp thêu" });

  session.openEdit(cat);
  const state = session.getSnapshot();
  assert.equal(state.isModalOpen, true);
  assert.equal(state.isEdit, true);
  assert.equal(state.editingCategory.id, 7);
  assert.equal(state.editingCategory.name, "Thiệp thêu");
});

test("15. saveCategory rejects empty name with saveError without API call", async () => {
  let apiCalled = false;
  const mockService = {
    createCategory: async () => {
      apiCalled = true;
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  session.openCreate();

  await session.saveCategory({ name: "   " });
  const state = session.getSnapshot();
  assert.equal(apiCalled, false);
  assert.equal(state.saveError, "Tên danh mục không được để trống.");
  assert.equal(state.saving, false);
});

test("16. saveCategory calls createCategory when isEdit is false", async () => {
  let createdPayload = null;
  const mockService = {
    getCategories: async () => [makeCategory({ id: 50, name: "Bookmark" })],
    createCategory: async (payload) => {
      createdPayload = payload;
      return { id: 50, ...payload };
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  session.openCreate();

  await session.saveCategory({
    name: "Bookmark thêu",
    description: "Thẻ kẹp sách thủ công",
    productType: "BOOKMARK",
    parentId: null,
  });

  const state = session.getSnapshot();
  assert.equal(createdPayload.name, "Bookmark thêu");
  assert.equal(state.isModalOpen, false);
  assert.equal(state.saving, false);
  assert.equal(state.successMessage, "Tạo danh mục mới thành công.");
  assert.equal(state.categories.length, 1);
});

test("17. saveCategory calls updateCategory when isEdit is true", async () => {
  let updatedId = null;
  let updatedPayload = null;
  const mockService = {
    getCategories: async () => [makeCategory({ id: 25, name: "Tranh Cưới Đẹp" })],
    updateCategory: async (id, payload) => {
      updatedId = id;
      updatedPayload = payload;
      return { id, ...payload };
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  session.openEdit(makeCategory({ id: 25, name: "Tranh Cưới" }));

  await session.saveCategory({
    name: "Tranh Cưới Đẹp",
    description: "Mô tả mới",
  });

  const state = session.getSnapshot();
  assert.equal(updatedId, 25);
  assert.equal(updatedPayload.name, "Tranh Cưới Đẹp");
  assert.equal(state.isModalOpen, false);
  assert.equal(state.successMessage, "Cập nhật danh mục thành công.");
});

test("18. saveCategory prevents concurrent double submit", async () => {
  let callCount = 0;
  const mockService = {
    getCategories: async () => [],
    createCategory: async () => {
      callCount++;
      await new Promise((r) => setTimeout(r, 20));
      return { id: 1 };
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  session.openCreate();

  const p1 = session.saveCategory({ name: "Category 1" });
  const p2 = session.saveCategory({ name: "Category 2" });
  await Promise.all([p1, p2]);

  assert.equal(callCount, 1);
});

test("19. deleteCategory removes category and refreshes tree on success", async () => {
  let deletedId = null;
  let categories = [
    makeCategory({ id: 1, name: "Danh mục A" }),
    makeCategory({ id: 2, name: "Danh mục B" }),
  ];

  const mockService = {
    getCategories: async () => categories,
    deleteCategory: async (id) => {
      deletedId = id;
      categories = categories.filter((c) => c.id !== id);
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  await session.loadCategories();
  assert.equal(session.getSnapshot().categories.length, 2);

  await session.deleteCategory(1);
  const state = session.getSnapshot();
  assert.equal(deletedId, 1);
  assert.equal(state.deletingId, null);
  assert.equal(state.deleteError, null);
  assert.equal(state.successMessage, "Xóa danh mục thành công.");
  assert.equal(state.categories.length, 1);
});

test("20. deleteCategory displays backend error on CATEGORY_IN_USE rejection", async () => {
  const mockService = {
    getCategories: async () => [makeCategory({ id: 10, name: "Đã có sản phẩm" })],
    deleteCategory: async () => {
      const error = new Error("Không thể xóa danh mục đang có sản phẩm.");
      error.response = {
        status: 400,
        data: {
          code: "CATEGORY_IN_USE",
          message: "Không thể xóa danh mục đang có sản phẩm.",
        },
      };
      throw error;
    },
  };

  const session = createAdminCategoriesSession({
    adminCategoryService: mockService,
    normalizeError: (err) => ({
      message: err?.response?.data?.message || err.message,
      code: err?.response?.data?.code,
    }),
  });

  await session.loadCategories();
  await session.deleteCategory(10);

  const state = session.getSnapshot();
  assert.equal(state.deletingId, null);
  assert.equal(state.deleteError, "Không thể xóa danh mục đang có sản phẩm.");
  assert.equal(state.categories.length, 1);
});

test("21. deleteCategory displays backend error on CATEGORY_HAS_CHILDREN rejection", async () => {
  const mockService = {
    getCategories: async () => [makeCategory({ id: 10, name: "Có danh mục con" })],
    deleteCategory: async () => {
      const error = new Error("Không thể xóa danh mục đang có danh mục con.");
      error.response = {
        status: 400,
        data: {
          code: "CATEGORY_HAS_CHILDREN",
          message: "Không thể xóa danh mục đang có danh mục con.",
        },
      };
      throw error;
    },
  };

  const session = createAdminCategoriesSession({
    adminCategoryService: mockService,
    normalizeError: (err) => ({
      message: err?.response?.data?.message || err.message,
      code: err?.response?.data?.code,
    }),
  });

  await session.loadCategories();
  await session.deleteCategory(10);

  const state = session.getSnapshot();
  assert.equal(state.deletingId, null);
  assert.equal(state.deleteError, "Không thể xóa danh mục đang có danh mục con.");
});

test("22. deleteCategory prevents concurrent duplicate deletion", async () => {
  let deleteCalls = 0;
  const mockService = {
    getCategories: async () => [],
    deleteCategory: async () => {
      deleteCalls++;
      await new Promise((r) => setTimeout(r, 20));
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });
  const p1 = session.deleteCategory(5);
  const p2 = session.deleteCategory(5);
  await Promise.all([p1, p2]);

  assert.equal(deleteCalls, 1);
});

// ── 23 - 25. Stale Request Guards & Nav Config Tests ─────────────────────────

test("23. stale loadCategories request does not overwrite newer result", async () => {
  let resolveReq1;
  let resolveReq2;

  const req1 = new Promise((res) => {
    resolveReq1 = () => res([makeCategory({ id: 1, name: "Stale List" })]);
  });
  const req2 = new Promise((res) => {
    resolveReq2 = () => res([makeCategory({ id: 2, name: "Fresh List" })]);
  });

  let callCount = 0;
  const mockService = {
    getCategories: async () => {
      callCount++;
      return callCount === 1 ? req1 : req2;
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });

  const p1 = session.loadCategories();
  const p2 = session.loadCategories();

  resolveReq2();
  await p2;
  assert.equal(session.getSnapshot().categories[0].name, "Fresh List");

  resolveReq1();
  await p1;
  // Should NOT be overwritten by Req 1
  assert.equal(session.getSnapshot().categories[0].name, "Fresh List");
});

test("24. stale loadCategories error does not overwrite current state", async () => {
  let rejectReq1;
  let resolveReq2;

  const req1 = new Promise((_, rej) => {
    rejectReq1 = () => rej(new Error("Stale Error"));
  });
  const req2 = new Promise((res) => {
    resolveReq2 = () => res([makeCategory({ id: 1, name: "Good List" })]);
  });

  let callCount = 0;
  const mockService = {
    getCategories: async () => {
      callCount++;
      return callCount === 1 ? req1 : req2;
    },
  };

  const session = createAdminCategoriesSession({ adminCategoryService: mockService });

  const p1 = session.loadCategories();
  const p2 = session.loadCategories();

  resolveReq2();
  await p2;
  assert.equal(session.getSnapshot().categories.length, 1);
  assert.equal(session.getSnapshot().error, null);

  rejectReq1();
  await p1;
  // State remains clean and unaffected by old error
  assert.equal(session.getSnapshot().categories.length, 1);
  assert.equal(session.getSnapshot().error, null);
});

test("25. admin nav config has Categories route marked as implemented: true", () => {
  const item = ADMIN_NAV_ITEMS.find((nav) => nav.path === "/admin/categories");
  assert.ok(item, "Categories nav item must exist");
  assert.equal(item.implemented, true, "Categories must be marked as implemented");
  assert.equal(item.label, "Danh mục");
});
