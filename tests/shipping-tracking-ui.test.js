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

test("Customer order pages omit shipment tracking while admin retains it", async () => {
  const history = await source("../src/pages/MyOrders.jsx");
  const detail = await source("../src/pages/OrderDetail.jsx");
  for (const jsx of [history, detail]) {
    assert.doesNotMatch(jsx, /Theo dõi giao hàng/i);
    assert.doesNotMatch(jsx, /trackingCode/);
    assert.doesNotMatch(jsx, /Đơn hàng chưa được bàn giao/);
  }
});
