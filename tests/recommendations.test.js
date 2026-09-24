import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRecommendationService } from "../src/services/createRecommendationService.js";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Home requests personalized or fallback recommendations", async () => {
  let request;
  const service = createRecommendationService({
    get: async (url, config) => { request = { url, config }; return { data: [{ id: 5 }] }; },
  });
  const result = await service.home({ limit: 20 });
  assert.deepEqual(request, { url: "/recommendations", config: { params: { limit: 20 }, signal: undefined } });
  assert.deepEqual(result, [{ id: 5 }]);
});

test("Product Detail requests recommendations for the current product", async () => {
  let request;
  const service = createRecommendationService({
    get: async (url, config) => { request = { url, config }; return { data: [{ id: 7 }] }; },
  });
  assert.deepEqual(await service.forProduct(12), [{ id: 7 }]);
  assert.deepEqual(request, { url: "/products/12/recommendations", config: { params: { limit: 4 }, signal: undefined } });
});

test("empty and malformed recommendation payloads become empty lists", async () => {
  const service = createRecommendationService({ get: async () => ({ data: null }) });
  assert.deepEqual(await service.home(), []);
  assert.deepEqual(await service.forProduct(1), []);
});

test("recommendation API errors remain errors, not fake results", async () => {
  const error = new Error("network");
  const service = createRecommendationService({ get: async () => { throw error; } });
  await assert.rejects(service.home(), error);
});

test("authenticated product view uses the dedicated behavior endpoint", async () => {
  let called;
  const service = createRecommendationService({ post: async (url) => { called = url; } });
  await service.recordView(9);
  assert.equal(called, "/recommendations/views/9");
});

test("Home renders recommended products without repeating featured products", async () => {
  const home = await source("../src/pages/Home.jsx");
  assert.match(home, /Dành cho bạn/);
  assert.match(home, /featuredIds\.has\(product\.id\)/);
  assert.match(home, /uniqueRecommendations\.map\(\(product\) => <ProductCard/);
  assert.match(home, /recommendationApi\.home/);
});

test("Home recommendation loading, error and empty states cannot break featured catalog", async () => {
  const home = await source("../src/pages/Home.jsx");
  assert.match(home, /recommendationLoading \?/);
  assert.match(home, /recommendationError \?/);
  assert.match(home, /Chưa có thêm sản phẩm phù hợp để gợi ý/);
  assert.match(home, /controller\.abort\(\)/);
  assert.match(home, /featuredProducts\.filter/);
});

test("Product Detail shows related ProductCards and retains reviews and add-to-cart", async () => {
  const detail = await source("../src/pages/ProductDetail.jsx");
  assert.match(detail, /Có thể bạn cũng thích/);
  assert.match(detail, /recommendations\.filter\(\(item\) => item\?\.id && item\.id !== product\.id\)/);
  assert.match(detail, /<ProductCard key={item\.id} product={item}/);
  assert.match(detail, /await addToCart\(product\.id, quantity\)/);
  assert.match(detail, /reviewSession\.load/);
});

test("Product Detail logs only authenticated USER views and isolates request failures", async () => {
  const detail = await source("../src/pages/ProductDetail.jsx");
  assert.match(detail, /status !== "authenticated" \|\| user\?\.role !== "USER"/);
  assert.match(detail, /recommendationApi\.recordView\(product\.id\)\.catch/);
  assert.match(detail, /recommendationError \?/);
  assert.match(detail, /recommendationApi\.forProduct/);
  assert.match(detail, /controller\.abort\(\)/);
});

test("ProductCard still navigates to real product detail", async () => {
  const card = await source("../src/components/ProductCard.jsx");
  assert.match(card, /\/product\/\$\{product\.id\}/);
});
