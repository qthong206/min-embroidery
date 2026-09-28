import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createAdminCategoryService } from "../src/services/createAdminCategoryService.js";
import { createAdminCategoriesSession } from "../src/services/createAdminCategoriesSession.js";
import { ADMIN_NAV_ITEMS } from "../src/services/adminNavConfig.js";

function mockApi() {
  const calls = [];
  return {
    calls,
    get: async (url) => (calls.push({ method: "GET", url }), { data: [] }),
    post: async (url, body) => (calls.push({ method: "POST", url, body }), { data: body }),
    put: async (url, body) => (calls.push({ method: "PUT", url, body }), { data: body }),
    delete: async (url) => (calls.push({ method: "DELETE", url }), { data: null }),
  };
}

test("category create payload excludes parentId and legacy productType", async () => {
  const api = mockApi();
  const service = createAdminCategoryService(api);
  await service.createCategory({ name: "  Tranh thêu  ", description: "  Mô tả  ", productType: "TRANH", trongLuongMacDinh: "600", isNew: true, parentId: 9 });
  assert.deepEqual(api.calls[0].body, { name: "Tranh thêu", description: "Mô tả", trongLuongMacDinh: 600, isNew: true });
  assert.equal("parentId" in api.calls[0].body, false);
  assert.equal("productType" in api.calls[0].body, false);
});

test("category update payload is flat", async () => {
  const api = mockApi(); const service = createAdminCategoryService(api);
  await service.updateCategory(3, { name: "Thiệp", parentId: 1, trongLuongMacDinh: "500" });
  assert.equal(api.calls[0].url, "/categories/3");
  assert.equal("parentId" in api.calls[0].body, false);
});

test("category service supports list, detail and delete", async () => {
  const api = mockApi(); const service = createAdminCategoryService(api);
  await service.getCategories(); await service.getCategoryById(2); await service.deleteCategory(2);
  assert.deepEqual(api.calls.map((c) => `${c.method} ${c.url}`), ["GET /categories", "GET /categories/2", "DELETE /categories/2"]);
});

test("category session stores the flat list unchanged", async () => {
  const categories = [{ id: 1, name: "Tranh thêu" }, { id: 2, name: "Thiệp" }];
  const session = createAdminCategoriesSession({ adminCategoryService: { getCategories: async () => categories } });
  await session.loadCategories();
  assert.deepEqual(session.getSnapshot().categories, categories);
  assert.equal("hierarchicalCategories" in session.getSnapshot(), false);
});

test("category session validates blank name", async () => {
  let called = false;
  const session = createAdminCategoriesSession({ adminCategoryService: { createCategory: async () => { called = true; } } });
  session.openCreate(); await session.saveCategory({ name: "  ", trongLuongMacDinh: "500" });
  assert.equal(called, false);
  assert.equal(session.getSnapshot().saveError, "Tên danh mục không được để trống.");
});

test("category session accepts 504g, closes modal and refreshes table", async () => {
  let created;
  const session = createAdminCategoriesSession({ adminCategoryService: { createCategory: async (data) => { created = data; }, getCategories: async () => [{ id: 1, name: "Thiệp" }] } });
  session.openCreate(); await session.saveCategory({ name: " Thiệp ", trongLuongMacDinh: "504" });
  assert.equal(created.name, "Thiệp");
  assert.equal(created.trongLuongMacDinh, 504);
  assert.equal(session.getSnapshot().isModalOpen, false);
  assert.equal(session.getSnapshot().successMessage, "Tạo danh mục mới thành công.");
  assert.equal(session.getSnapshot().categories.length, 1);
});

test("category session updates 500g to 300g and closes modal", async () => {
  let updatedId; let updatedPayload;
  const service = { updateCategory: async (id, payload) => { updatedId = id; updatedPayload = payload; }, getCategories: async () => [{ id: 7, name: "Mới", trongLuongMacDinh: 300 }] };
  const session = createAdminCategoriesSession({ adminCategoryService: service });
  session.openEdit({ id: 7, name: "Cũ" }); await session.saveCategory({ name: "Mới", trongLuongMacDinh: "300" });
  assert.equal(updatedId, 7);
  assert.equal(updatedPayload.trongLuongMacDinh, 300);
  assert.equal(session.getSnapshot().isModalOpen, false);
  assert.equal(session.getSnapshot().categories[0].trongLuongMacDinh, 300);
  assert.equal(session.getSnapshot().successMessage, "Cập nhật danh mục thành công.");
});

test("category session accepts minimum positive integer weight", async () => {
  let payload;
  const session = createAdminCategoriesSession({ adminCategoryService: { createCategory: async (data) => { payload = data; }, getCategories: async () => [] } });
  session.openCreate(); await session.saveCategory({ name: "Nhẹ", trongLuongMacDinh: "1" });
  assert.equal(payload.trongLuongMacDinh, 1);
  assert.equal(session.getSnapshot().saveError, null);
});

test("category session shows clear validation for blank weight", async () => {
  let called = false;
  const session = createAdminCategoriesSession({ adminCategoryService: { createCategory: async () => { called = true; } } });
  session.openCreate(); await session.saveCategory({ name: "Thiệp", trongLuongMacDinh: "" });
  assert.equal(called, false);
  assert.equal(session.getSnapshot().saveError, "Khối lượng mặc định không được để trống.");
});

test("category session rejects zero, negative, decimal and text weight", async () => {
  for (const invalid of ["0", "-1", "1.5", "abc"]) {
    let called = false;
    const session = createAdminCategoriesSession({ adminCategoryService: { createCategory: async () => { called = true; } } });
    session.openCreate(); await session.saveCategory({ name: "Thiệp", trongLuongMacDinh: invalid });
    assert.equal(called, false);
    assert.equal(session.getSnapshot().saveError, "Khối lượng mặc định phải là số nguyên dương.");
  }
});

test("category delete reports category-size constraint", async () => {
  const session = createAdminCategoriesSession({ adminCategoryService: { deleteCategory: async () => { throw new Error("Danh mục đang có kích thước."); } } });
  await session.deleteCategory(4);
  assert.equal(session.getSnapshot().deleteError, "Danh mục đang có kích thước.");
});

test("stale category response cannot replace newer list", async () => {
  let firstResolve; let calls = 0;
  const session = createAdminCategoriesSession({ adminCategoryService: { getCategories: () => ++calls === 1 ? new Promise((r) => { firstResolve = r; }) : Promise.resolve([{ id: 2, name: "Mới" }]) } });
  const first = session.loadCategories(); const second = session.loadCategories();
  await second; firstResolve([{ id: 1, name: "Cũ" }]); await first;
  assert.equal(session.getSnapshot().categories[0].name, "Mới");
});

test("Admin Category UI has no parent or hierarchy controls", () => {
  const source = fs.readFileSync(new URL("../src/pages/admin/AdminCategories.jsx", import.meta.url), "utf8");
  assert.equal(source.includes("parentId"), false);
  assert.equal(source.includes("danh mục cha"), false);
  assert.equal(source.includes("hierarchicalCategories"), false);
  assert.equal(source.includes("productType"), false);
  assert.equal(source.includes("Loại size"), false);
  assert.match(source, /step="1"/);
  assert.match(source, /noValidate/);
  assert.equal(source.includes("e.target.value ? Number(e.target.value) : 500"), false);
});

test("Categories navigation remains implemented", () => {
  assert.equal(ADMIN_NAV_ITEMS.find((item) => item.path === "/admin/categories")?.implemented, true);
});
