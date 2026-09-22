import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (relative) => readFile(new URL(relative, import.meta.url), "utf8");

test("AdminOrders exposes create, confirmation, refresh and tracking fields", async () => {
  const jsx = await source("../src/pages/AdminOrders.jsx");
  assert.match(jsx, /Tạo vận đơn GHTK/);
  assert.match(jsx, /Xác nhận tạo/);
  assert.match(jsx, /Làm mới trạng thái vận chuyển/);
  assert.match(jsx, /shippingLastSyncedAt/);
});

test("MyOrders displays shipment data without admin shipment actions", async () => {
  const jsx = await source("../src/pages/MyOrders.jsx");
  assert.match(jsx, /Giao Hàng Tiết Kiệm/);
  assert.match(jsx, /trackingCode/);
  assert.match(jsx, /Đơn hàng chưa được bàn giao cho đơn vị vận chuyển/);
  assert.doesNotMatch(jsx, /Tạo vận đơn GHTK/);
  assert.doesNotMatch(jsx, /Làm mới trạng thái vận chuyển/);
});
