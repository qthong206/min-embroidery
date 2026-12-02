import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createReviewService } from "../src/services/createReviewService.js";
import { createReviewSession } from "../src/services/createReviewSession.js";

const summary = { averageRating: 4, reviewCount: 1, breakdown: { 4: 1 } };
const review = { id: 11, productId: 7, rating: 4, comment: "Đẹp", reviewerName: "Lan" };

function service(overrides = {}) {
  return {
    getProductReviews: async () => [review],
    getSummary: async () => summary,
    getEligibility: async () => ({ eligible: true, review: null }),
    create: async (_productId, payload) => ({ ...review, ...payload }),
    update: async (_reviewId, payload) => ({ ...review, ...payload }),
    ...overrides,
  };
}

test("review API uses canonical public and authenticated endpoints", async () => {
  const calls = [];
  const api = {
    get: async (url) => { calls.push(["GET", url]); return { data: url.endsWith("summary") ? summary : [] }; },
    post: async (url, body) => { calls.push(["POST", url, body]); return { data: review }; },
    put: async (url, body) => { calls.push(["PUT", url, body]); return { data: review }; },
    delete: async (url) => { calls.push(["DELETE", url]); },
  };
  const reviews = createReviewService(api);
  await reviews.getProductReviews(7);
  await reviews.getSummary(7);
  await reviews.getMine();
  await reviews.getEligibility(7);
  await reviews.create(7, { rating: 5, comment: "Tốt" });
  await reviews.update(11, { rating: 4, comment: "Đẹp" });
  await reviews.remove(11);
  assert.deepEqual(calls.map((call) => call.slice(0, 2)), [
    ["GET", "/reviews/product/7"],
    ["GET", "/reviews/product/7/summary"],
    ["GET", "/reviews/me"],
    ["GET", "/reviews/eligibility/7"],
    ["POST", "/reviews/product/7"],
    ["PUT", "/reviews/11"],
    ["DELETE", "/reviews/11"],
  ]);
});

test("ProductDetail session loads reviews and summary", async () => {
  const session = createReviewSession({ reviewService: service() });
  await session.load(7, false);
  assert.deepEqual(session.getSnapshot().reviews, [review]);
  assert.equal(session.getSnapshot().summary.averageRating, 4);
  assert.equal(session.getSnapshot().eligibility, null);
});

test("zero-review state preserves canonical zero summary", async () => {
  const session = createReviewSession({ reviewService: service({
    getProductReviews: async () => [],
    getSummary: async () => ({ averageRating: 0, reviewCount: 0, breakdown: {} }),
  }) });
  await session.load(7);
  assert.equal(session.getSnapshot().reviews.length, 0);
  assert.equal(session.getSnapshot().summary.reviewCount, 0);
});

test("eligibility failure does not hide the public empty review state", async () => {
  const session = createReviewSession({
    reviewService: service({
      getProductReviews: async () => [],
      getSummary: async () => ({ averageRating: 0, reviewCount: 0, breakdown: {} }),
      getEligibility: async () => { throw new Error("eligibility unavailable"); },
    }),
    normalizeError: () => ({ message: "Chưa thể kiểm tra quyền đánh giá." }),
  });
  await session.load(7, true);
  assert.equal(session.getSnapshot().loadError, null);
  assert.equal(session.getSnapshot().reviews.length, 0);
  assert.equal(session.getSnapshot().summary.reviewCount, 0);
  assert.equal(session.getSnapshot().eligibilityError, "Chưa thể kiểm tra quyền đánh giá.");
});

test("authenticated load uses backend eligibility", async () => {
  let eligibilityCalls = 0;
  const session = createReviewSession({ reviewService: service({
    getEligibility: async () => { eligibilityCalls += 1; return { eligible: false, review: null }; },
  }) });
  await session.load(7, true);
  assert.equal(eligibilityCalls, 1);
  assert.deepEqual(session.getSnapshot().eligibility, { eligible: false, review: null });
});

test("create review updates list from canonical response", async () => {
  const saved = { ...review, id: 12, rating: 5, comment: "Rất đẹp" };
  const session = createReviewSession({ reviewService: service({
    getProductReviews: async () => [],
    getSummary: async () => ({ averageRating: 0, reviewCount: 0, breakdown: {} }),
    create: async () => saved,
  }) });
  await session.load(7, true);
  assert.equal(await session.save(7, { rating: 5, comment: "Rất đẹp" }), saved);
  assert.deepEqual(session.getSnapshot().reviews, [saved]);
  assert.equal(session.getSnapshot().summary.averageRating, 5);
});

test("edit review replaces existing review instead of duplicating", async () => {
  const edited = { ...review, rating: 5, comment: "Tuyệt" };
  let updates = 0;
  const session = createReviewSession({ reviewService: service({
    getEligibility: async () => ({ eligible: true, review }),
    update: async () => { updates += 1; return edited; },
  }) });
  await session.load(7, true);
  await session.save(7, { rating: 5, comment: "Tuyệt" });
  assert.equal(updates, 1);
  assert.equal(session.getSnapshot().reviews.length, 1);
  assert.deepEqual(session.getSnapshot().reviews[0], edited);
});

test("rating validation blocks request outside one to five", async () => {
  let creates = 0;
  const session = createReviewSession({ reviewService: service({ create: async () => { creates += 1; } }) });
  await session.load(7, true);
  assert.equal(await session.save(7, { rating: 0, comment: "" }), null);
  assert.equal(creates, 0);
  assert.match(session.getSnapshot().saveError, /1 đến 5/);
});

test("duplicate submit guard sends only one request", async () => {
  let resolveCreate;
  let creates = 0;
  const pending = new Promise((resolve) => { resolveCreate = resolve; });
  const session = createReviewSession({ reviewService: service({
    getProductReviews: async () => [],
    create: async () => { creates += 1; return pending; },
  }) });
  await session.load(7, true);
  const first = session.save(7, { rating: 5, comment: "Đẹp" });
  const second = session.save(7, { rating: 5, comment: "Đẹp" });
  assert.equal(await second, null);
  assert.equal(creates, 1);
  resolveCreate(review);
  await first;
});

test("failed request keeps previous reviews intact", async () => {
  const session = createReviewSession({
    reviewService: service({ create: async () => { throw new Error("provider down"); } }),
    normalizeError: () => ({ message: "Không thể lưu đánh giá." }),
  });
  await session.load(7, true);
  const before = session.getSnapshot().reviews;
  await session.save(7, { rating: 5, comment: "Đẹp" });
  assert.deepEqual(session.getSnapshot().reviews, before);
  assert.equal(session.getSnapshot().saveError, "Không thể lưu đánh giá.");
});

test("ProductDetail renders review text through React without raw HTML", async () => {
  const source = await readFile(new URL("../src/pages/ProductDetail.jsx", import.meta.url), "utf8");
  assert.match(source, /data-reviews-section/);
  assert.match(source, /Sản phẩm chưa có đánh giá/);
  assert.match(source, /Đánh giá từ khách hàng đã mua sản phẩm sẽ được hiển thị tại đây/);
  assert.match(source, /Chưa thể tải đánh giá/);
  assert.match(source, /review\.comment/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  assert.match(source, /reviewSession\.load\(id, status === "authenticated"\)/);
  assert.doesNotMatch(source, /status === "authenticated" && user\?\.role === "USER"/);
});

test("OrderDetail gates review action to COMPLETED and backend eligibility", async () => {
  const source = await readFile(new URL("../src/pages/OrderDetail.jsx", import.meta.url), "utf8");
  assert.match(source, /order\.status === "COMPLETED"/);
  assert.match(source, /loadProductReviewEligibility/);
  assert.match(source, /reviewState\?\.eligible === true/);
  assert.match(source, /Sửa đánh giá/);
  assert.match(source, /Đánh giá sản phẩm/);
  assert.match(source, /#product-reviews/);
});
