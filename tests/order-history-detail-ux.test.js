import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("history uses dedicated order detail navigation without accordion UI", async () => {
  const history = await source("../src/pages/MyOrders.jsx");
  const app = await source("../src/App.jsx");
  assert.match(history, /Lịch sử mua hàng/);
  assert.match(history, /navigate\(`\/account\/orders\/\$\{id\}`\)/);
  assert.doesNotMatch(history, /aria-expanded|isExpanded|Expanded Detail/);
  assert.match(history, /event\.stopPropagation\(\)/);
  assert.match(app, /path="\/account\/orders\/:id"/);
});

test("order detail renders required data, note and clickable products", async () => {
  const detail = await source("../src/pages/OrderDetail.jsx");
  for (const label of ["Trạng thái đơn hàng", "Trạng thái thanh toán", "Phương thức thanh toán", "Phương thức vận chuyển", "Địa chỉ nhận hàng", "Ghi chú đơn hàng", "Tạm tính", "Phí vận chuyển", "Tổng thanh toán"]) {
    assert.match(detail, new RegExp(label));
  }
  assert.match(detail, /openProduct\(item\.productId\)/);
  assert.doesNotMatch(detail, /Theo dõi giao hàng|trackingCode|Thực hiện đơn/);
});

test("customer navigation consistently says Lịch sử mua hàng", async () => {
  const files = await Promise.all([
    source("../src/components/AccountCenterShell.jsx"),
    source("../src/components/Header.jsx"),
    source("../src/components/Footer.jsx"),
    source("../src/pages/Checkout.jsx"),
  ]);
  for (const content of files) assert.match(content, /Lịch sử mua hàng|lịch sử mua hàng/);
  for (const content of files) assert.doesNotMatch(content, /Đơn hàng của tôi|Xem đơn hàng của tôi/);
});

test("admin and customer detail render order note without exposing admin notes", async () => {
  const customer = await source("../src/pages/OrderDetail.jsx");
  const admin = await source("../src/pages/AdminOrders.jsx");
  assert.match(customer, /order\.customerNote/);
  assert.match(admin, /order\.customerNote/);
  assert.doesNotMatch(customer, /adminNote/);
});
