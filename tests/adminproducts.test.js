import test from "node:test";
import assert from "node:assert/strict";
import { createAdminProductService } from "../src/services/createAdminProductService.js";
import { createAdminProductsSession } from "../src/services/createAdminProductsSession.js";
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

function makeProduct(overrides = {}) {
  return {
    id: 1,
    name: "Áo dài thêu hoa mai",
    description: "Mẫu áo dài thủ công cao cấp",
    mainImage: "https://example.com/main.jpg",
    subImages: ["https://example.com/sub1.jpg", "https://example.com/sub2.jpg"],
    videoUrl: "https://example.com/video.mp4",
    price: 850000,
    size: "M",
    sizeOptionId: 10,
    sizeOptionName: "Size M",
    categoryId: 2,
    categoryName: "Áo dài",
    stock: 15,
    trongLuongRieng: 350,
    completionTime: "3-5 ngày",
    customerNote: "May đo theo yêu cầu",
    adminNote: "Ưu tiên thợ bậc 3",
    discountPercent: 10,
    enableDiscount: true,
    isNew: true,
    isActive: true,
    ...overrides,
  };
}

// ── 1 - 5. Admin Product Service Tests ────────────────────────────────────────

test("1. getProducts calls GET /admin/products", async () => {
  const mockApi = createMockApi();
  const service = createAdminProductService(mockApi);

  await service.getProducts();
  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/admin/products");
});

test("2. getProductById calls GET /products/{id}", async () => {
  const mockApi = createMockApi();
  const service = createAdminProductService(mockApi);

  await service.getProductById(42);
  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/products/42");
});

test("3. createProduct sanitizes payload and calls POST /products", async () => {
  const mockApi = createMockApi();
  const service = createAdminProductService(mockApi);

  await service.createProduct({
    name: "   Áo thêu tay sen   ",
    description: "  Mô tả sản phẩm  ",
    price: "450000",
    stock: "8",
    trongLuongRieng: "300",
    discountPercent: "15",
    subImages: ["  https://example.com/img1.jpg  ", "", null, "https://example.com/img2.jpg"],
    enableDiscount: 1,
    isNew: 1,
    isActive: false,
    categoryId: "5",
    sizeOptionId: "2",
    size: "free text must be ignored",
  });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "POST");
  assert.equal(mockApi.calls[0].url, "/products");

  const body = mockApi.calls[0].body;
  assert.equal(body.name, "Áo thêu tay sen");
  assert.equal(body.description, "Mô tả sản phẩm");
  assert.equal(body.price, 450000);
  assert.equal(body.stock, 8);
  assert.equal(body.trongLuongRieng, 300);
  assert.equal(body.discountPercent, 15);
  assert.deepEqual(body.subImages, [
    "https://example.com/img1.jpg",
    "https://example.com/img2.jpg",
  ]);
  assert.equal(body.enableDiscount, true);
  assert.equal(body.isNew, true);
  assert.equal(body.isActive, false);
  assert.equal(body.categoryId, 5);
  assert.equal(body.sizeOptionId, 2);
  assert.equal("size" in body, false);
});

test("4. updateProduct calls PUT /products/{id} with sanitized payload", async () => {
  const mockApi = createMockApi();
  const service = createAdminProductService(mockApi);

  await service.updateProduct(99, {
    name: "Tên sửa",
    price: 600000,
  });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "PUT");
  assert.equal(mockApi.calls[0].url, "/products/99");
  assert.equal(mockApi.calls[0].body.name, "Tên sửa");
  assert.equal(mockApi.calls[0].body.price, 600000);
});

test("5. deleteProduct calls DELETE /products/{id}", async () => {
  const mockApi = createMockApi();
  const service = createAdminProductService(mockApi);

  await service.deleteProduct(77);
  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "DELETE");
  assert.equal(mockApi.calls[0].url, "/products/77");
});

// ── 6 - 20. Session Logic & Concurrency Tests ─────────────────────────────────

test("6. session starts with default clean state", () => {
  const session = createAdminProductsSession({
    adminProductService: createAdminProductService(createMockApi()),
  });

  const state = session.getSnapshot();
  assert.deepEqual(state.products, []);
  assert.equal(state.loading, false);
  assert.equal(state.error, null);
  assert.equal(state.isModalOpen, false);
  assert.equal(state.saving, false);
  assert.equal(state.deletingId, null);
});

test("7. loadProducts populates products and toggles loading state", async () => {
  const p1 = makeProduct({ id: 10, name: "Sản phẩm A" });
  const mockService = {
    getProducts: async () => [p1],
  };

  const session = createAdminProductsSession({
    adminProductService: mockService,
  });

  const states = [];
  session.subscribe(() => states.push(session.getSnapshot()));

  await session.loadProducts();

  const finalState = session.getSnapshot();
  assert.equal(finalState.loading, false);
  assert.equal(finalState.error, null);
  assert.equal(finalState.products.length, 1);
  assert.equal(finalState.products[0].name, "Sản phẩm A");
  assert.equal(states.some((s) => s.loading === true), true);
});

test("8. loadProducts protects against stale async responses", async () => {
  let resolveReq1;
  let resolveReq2;

  const mockService = {
    getProducts: () => {
      if (!resolveReq1) {
        return new Promise((resolve) => {
          resolveReq1 = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveReq2 = resolve;
      });
    },
  };

  const session = createAdminProductsSession({
    adminProductService: mockService,
  });

  // Launch request 1
  const promise1 = session.loadProducts();
  // Launch request 2 immediately
  const promise2 = session.loadProducts();

  // Request 2 completes first with newer data
  resolveReq2([makeProduct({ id: 2, name: "Sản phẩm mới nhất" })]);
  await promise2;

  assert.equal(session.getSnapshot().products[0].name, "Sản phẩm mới nhất");

  // Stale request 1 completes later with older data
  resolveReq1([makeProduct({ id: 1, name: "Sản phẩm cũ" })]);
  await promise1;

  // Stale response must NOT overwrite state
  assert.equal(session.getSnapshot().products[0].name, "Sản phẩm mới nhất");
});

test("9. loadProducts handles and normalizes network error", async () => {
  const mockService = {
    getProducts: async () => {
      throw new Error("Lỗi kết nối máy chủ");
    },
  };

  const session = createAdminProductsSession({
    adminProductService: mockService,
  });

  await session.loadProducts();

  const state = session.getSnapshot();
  assert.equal(state.loading, false);
  assert.equal(state.error, "Lỗi kết nối máy chủ");
  assert.deepEqual(state.products, []);
});

test("10. loadCategories keeps categories flat", async () => {
  const cats = [
    { id: 1, name: "Tranh thêu" },
    { id: 2, name: "Thiệp" },
  ];

  const session = createAdminProductsSession({
    adminProductService: createAdminProductService(createMockApi()),
    adminCategoryService: {
      getCategories: async () => cats,
    },
  });

  await session.loadCategories();

  const state = session.getSnapshot();
  assert.equal(state.categories.length, 2);
  assert.deepEqual(state.categories, cats);
  assert.equal("hierarchicalCategories" in state, false);
});

test("10b. loadSizeOptions loads sizes for the selected category", async () => {
  const calls = [];
  const session = createAdminProductsSession({ adminProductService: createAdminProductService(createMockApi()), adminSizeService: { getSizes: async (categoryId) => { calls.push(categoryId); return [{ id: 8, name: "20 × 30 cm", categoryId: 2 }]; } } });
  await session.loadSizeOptions(2);
  assert.deepEqual(calls, [2]);
  assert.equal(session.getSnapshot().sizeOptions[0].categoryId, 2);
});

test("10c. clearing category invalidates loaded size options", async () => {
  const session = createAdminProductsSession({ adminProductService: createAdminProductService(createMockApi()), adminSizeService: { getSizes: async () => [{ id: 8, name: "20 × 30 cm" }] } });
  await session.loadSizeOptions(2); await session.loadSizeOptions("");
  assert.deepEqual(session.getSnapshot().sizeOptions, []);
});

test("11. openCreate and closeModal manage modal state", () => {
  const session = createAdminProductsSession({
    adminProductService: createAdminProductService(createMockApi()),
  });

  session.openCreate();
  assert.equal(session.getSnapshot().isModalOpen, true);
  assert.equal(session.getSnapshot().isEdit, false);

  session.closeModal();
  assert.equal(session.getSnapshot().isModalOpen, false);
});

test("12. openEdit populates editingProduct in session", () => {
  const session = createAdminProductsSession({
    adminProductService: createAdminProductService(createMockApi()),
  });

  const p = makeProduct({ id: 55, name: "Áo thêu rồng" });
  session.openEdit(p);

  const state = session.getSnapshot();
  assert.equal(state.isModalOpen, true);
  assert.equal(state.isEdit, true);
  assert.equal(state.editingProduct.id, 55);
});

test("13. saveProduct validates empty name before calling service", async () => {
  let called = false;
  const session = createAdminProductsSession({
    adminProductService: {
      createProduct: async () => {
        called = true;
      },
    },
  });

  session.openCreate();
  await session.saveProduct({ name: "   ", price: 100000, stock: 5 });

  assert.equal(called, false);
  assert.equal(session.getSnapshot().saveError, "Tên sản phẩm không được để trống.");
});

test("14. saveProduct validates negative price", async () => {
  let called = false;
  const session = createAdminProductsSession({
    adminProductService: {
      createProduct: async () => {
        called = true;
      },
    },
  });

  session.openCreate();
  await session.saveProduct({ name: "Áo thêu", price: -50000, stock: 5 });

  assert.equal(called, false);
  assert.equal(session.getSnapshot().saveError, "Giá sản phẩm phải lớn hơn hoặc bằng 0.");
});

test("15. saveProduct validates negative stock", async () => {
  let called = false;
  const session = createAdminProductsSession({
    adminProductService: {
      createProduct: async () => {
        called = true;
      },
    },
  });

  session.openCreate();
  await session.saveProduct({ name: "Áo thêu", price: 100000, stock: -3 });

  assert.equal(called, false);
  assert.equal(session.getSnapshot().saveError, "Số lượng tồn kho không được âm.");
});

test("16. saveProduct validates discountPercent range (0 - 100)", async () => {
  let called = false;
  const session = createAdminProductsSession({
    adminProductService: {
      createProduct: async () => {
        called = true;
      },
    },
  });

  session.openCreate();
  await session.saveProduct({ name: "Áo thêu", price: 100000, stock: 5, discountPercent: 120 });

  assert.equal(called, false);
  assert.equal(session.getSnapshot().saveError, "Phần trăm giảm giá phải từ 0 đến 100.");
});

test("17. saveProduct prevents duplicate submissions while request is in flight", async () => {
  let callCount = 0;
  let resolveReq;

  const session = createAdminProductsSession({
    adminProductService: {
      createProduct: () => {
        callCount++;
        return new Promise((resolve) => {
          resolveReq = resolve;
        });
      },
      getProducts: async () => [],
    },
  });

  session.openCreate();
  const p1 = session.saveProduct({ name: "Sản phẩm 1", price: 50000, stock: 2 });
  const p2 = session.saveProduct({ name: "Sản phẩm 1", price: 50000, stock: 2 });

  assert.equal(callCount, 1);

  resolveReq({});
  await Promise.all([p1, p2]);
});

test("18. saveProduct preserves sizeOptionId when editing product", async () => {
  let passedPayload = null;
  const session = createAdminProductsSession({
    adminProductService: {
      updateProduct: async (id, payload) => {
        passedPayload = payload;
      },
      getProducts: async () => [],
    },
  });

  const p = makeProduct({ id: 10, sizeOptionId: 88 });
  session.openEdit(p);

  await session.saveProduct({
    name: "Tên cập nhật",
    price: 200000,
    stock: 5,
    // sizeOptionId is undefined here -> must preserve existing 88
  });

  assert.equal(passedPayload.sizeOptionId, 88);
});

test("19. deleteProduct calls service and handles PRODUCT_IN_USE error", async () => {
  const session = createAdminProductsSession({
    adminProductService: {
      deleteProduct: async () => {
        const err = new Error("Không thể xóa sản phẩm đang được sử dụng.");
        err.response = {
          data: {
            code: "PRODUCT_IN_USE",
            message: "Không thể xóa sản phẩm đang được sử dụng. Vui lòng chuyển sản phẩm sang trạng thái Ngừng bán.",
          },
        };
        throw err;
      },
    },
    normalizeError: (err) => ({
      code: err?.response?.data?.code,
      message: err?.response?.data?.message || err.message,
    }),
  });

  const p = makeProduct({ id: 7 });
  session.openDeleteConfirm(p);
  await session.deleteProduct(7);

  const state = session.getSnapshot();
  assert.equal(state.deletingId, null);
  assert.equal(
    state.deleteError,
    "Không thể xóa sản phẩm đang được sử dụng. Vui lòng chuyển sản phẩm sang trạng thái Ngừng bán."
  );
});

test("20. toggleProductActive: duplicate concurrent toggle on same product calls PUT only once", async () => {
  let callCount = 0;
  let resolveReq;
  const p = makeProduct({ id: 15, isActive: true });

  const session = createAdminProductsSession({
    adminProductService: {
      getProducts: async () => [p],
      updateProduct: async () => {
        callCount++;
        return new Promise((resolve) => {
          resolveReq = resolve;
        });
      },
    },
  });

  await session.loadProducts();

  // Trigger two concurrent toggles
  const p1 = session.toggleProductActive(p);
  const p2 = session.toggleProductActive(p);

  assert.equal(callCount, 1);
  assert.equal(session.getSnapshot().togglingId, 15);

  resolveReq(makeProduct({ id: 15, isActive: false }));
  await Promise.all([p1, p2]);

  assert.equal(session.getSnapshot().togglingId, null);
  assert.equal(session.getSnapshot().products[0].isActive, false);
});

test("21. toggleProductActive: uses canonical ProductResponse from backend", async () => {
  const p = makeProduct({ id: 20, name: "Tên cũ", isActive: true });
  const canonicalResponse = makeProduct({
    id: 20,
    name: "Tên từ backend",
    isActive: false,
    adminNote: "Đã cập nhật tự động",
  });

  const session = createAdminProductsSession({
    adminProductService: {
      getProducts: async () => [p],
      updateProduct: async () => canonicalResponse,
    },
  });

  await session.loadProducts();
  await session.toggleProductActive(p);

  const state = session.getSnapshot();
  assert.equal(state.togglingId, null);
  assert.equal(state.products[0].name, "Tên từ backend");
  assert.equal(state.products[0].isActive, false);
  assert.equal(state.products[0].adminNote, "Đã cập nhật tự động");
  assert.equal(state.successMessage, "Đã chuyển sản phẩm sang trạng thái Ngừng bán.");
});

test("22. toggleProductActive: failure preserves original isActive and clears togglingId", async () => {
  const p = makeProduct({ id: 30, isActive: true });

  const session = createAdminProductsSession({
    adminProductService: {
      getProducts: async () => [p],
      updateProduct: async () => {
        throw new Error("Lỗi mạng khi cập nhật trạng thái");
      },
    },
  });

  await session.loadProducts();
  await session.toggleProductActive(p);

  const state = session.getSnapshot();
  assert.equal(state.togglingId, null);
  assert.equal(state.products[0].isActive, true);
  assert.equal(state.deleteError, "Lỗi mạng khi cập nhật trạng thái");
});

test("23. ADMIN_NAV_ITEMS enables /admin/products with implemented: true", () => {
  const item = ADMIN_NAV_ITEMS.find((n) => n.path === "/admin/products");
  assert.ok(item, "/admin/products should exist in ADMIN_NAV_ITEMS");
  assert.equal(item.implemented, true);
  assert.equal(item.label, "Sản phẩm");
  assert.equal(item.icon, "products");
});
