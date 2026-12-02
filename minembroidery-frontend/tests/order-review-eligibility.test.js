import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  completedOrderProductIds,
  loadProductReviewEligibility,
  reviewActionForOrder,
} from "../src/services/orderReviewEligibility.js";

const order = (status, productIds) => ({ status, items: productIds.map((productId) => ({ productId })) });
const ready = (eligible, review = null) => ({ status: "ready", value: { eligible, review } });

test("completed unreviewed order exposes Đánh giá sản phẩm", () => {
  assert.deepEqual(reviewActionForOrder(order("COMPLETED", [28]), { 28: ready(true) }), {
    loading: false, productId: 28, directToProduct: true, label: "Đánh giá sản phẩm",
  });
});

test("completed reviewed order exposes Sửa đánh giá", () => {
  const action = reviewActionForOrder(order("COMPLETED", [28]), { 28: ready(true, { id: 9 }) });
  assert.equal(action.label, "Sửa đánh giá");
  assert.equal(action.productId, 28);
});

test("pending and cancelled orders never expose review action", () => {
  for (const status of ["PENDING", "CANCELLED"]) {
    assert.equal(reviewActionForOrder(order(status, [28]), { 28: ready(true) }), null);
  }
});

test("multi-product order targets the first eligible unreviewed product through detail", () => {
  const action = reviewActionForOrder(order("COMPLETED", [1, 2, 3]), {
    1: ready(true, { id: 10 }),
    2: ready(false),
    3: ready(true),
  });
  assert.equal(action.label, "Đánh giá sản phẩm");
  assert.equal(action.productId, 3);
  assert.equal(action.directToProduct, false);
});

test("eligibility loader queries every completed product and contains failures", async () => {
  const calls = [];
  const byProduct = await loadProductReviewEligibility([1, 2], {
    async getEligibility(productId) {
      calls.push(productId);
      if (productId === 2) throw new Error("network");
      return { eligible: true, review: null };
    },
  });
  assert.deepEqual(calls, [1, 2]);
  assert.equal(byProduct[1].status, "ready");
  assert.equal(byProduct[2].status, "error");
  assert.equal(reviewActionForOrder(order("COMPLETED", [2]), byProduct), null);
});

test("history fetches eligibility and review click cannot trigger card navigation", async () => {
  const source = await readFile(new URL("../src/pages/MyOrders.jsx", import.meta.url), "utf8");
  assert.match(source, /completedOrderProductIds\(state\.orders\)/);
  assert.match(source, /loadProductReviewEligibility\(productIds, reviewApi\)/);
  assert.match(source, /onClick=\{stop\(onReview\)\}/);
  assert.match(source, /event\.stopPropagation\(\)/);
  assert.match(source, /#product-reviews/);
  assert.match(source, /#order-products/);
});

test("completed product ids exclude pending and cancelled orders", () => {
  assert.deepEqual(completedOrderProductIds([
    order("COMPLETED", [1, 2]), order("PENDING", [3]), order("CANCELLED", [4]), order("COMPLETED", [2]),
  ]), [1, 2]);
});
