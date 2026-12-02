import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createAdminSizeService } from "../src/services/createAdminSizeService.js";
import { ADMIN_NAV_ITEMS } from "../src/services/adminNavConfig.js";

function api() {
  const calls = [];
  return {
    calls,
    get: async (url, config) => (calls.push({ method: "GET", url, config }), { data: [] }),
    post: async (url, body) => (calls.push({ method: "POST", url, body }), { data: body }),
    put: async (url, body) => (calls.push({ method: "PUT", url, body }), { data: body }),
    delete: async (url) => (calls.push({ method: "DELETE", url }), { data: null }),
  };
}

test("size list can filter by category", async () => {
  const client = api(); const service = createAdminSizeService(client);
  await service.getSizes(4);
  assert.deepEqual(client.calls[0], { method: "GET", url: "/admin/sizes", config: { params: { categoryId: 4 } } });
});

test("size list supports no category filter", async () => {
  const client = api(); const service = createAdminSizeService(client);
  await service.getSizes();
  assert.equal(client.calls[0].config, undefined);
});

test("size create trims name and converts category id", async () => {
  const client = api(); const service = createAdminSizeService(client);
  await service.createSize({ name: " 20 × 30 cm ", categoryId: "2" });
  assert.deepEqual(client.calls[0], { method: "POST", url: "/admin/sizes", body: { name: "20 × 30 cm", categoryId: 2 } });
});

test("size update uses the canonical admin endpoint", async () => {
  const client = api(); const service = createAdminSizeService(client);
  await service.updateSize(7, { name: "15 × 20 cm", categoryId: 1 });
  assert.equal(client.calls[0].url, "/admin/sizes/7");
});

test("size delete uses the canonical admin endpoint", async () => {
  const client = api(); const service = createAdminSizeService(client);
  await service.deleteSize(7);
  assert.deepEqual(client.calls[0], { method: "DELETE", url: "/admin/sizes/7" });
});

test("Admin Size page includes CRUD, category filter and empty state", () => {
  const source = fs.readFileSync(new URL("../src/pages/admin/AdminSizes.jsx", import.meta.url), "utf8");
  assert.match(source, /Lọc theo danh mục/);
  assert.match(source, /Chưa có kích thước cho danh mục này/);
  assert.match(source, /createSize/);
  assert.match(source, /updateSize/);
  assert.match(source, /deleteSize/);
});

test("Size navigation is implemented", () => {
  const item = ADMIN_NAV_ITEMS.find((entry) => entry.path === "/admin/sizes");
  assert.equal(item?.implemented, true);
  assert.equal(item?.label, "Kích thước");
});
