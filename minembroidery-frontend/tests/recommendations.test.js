import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRecommendationService } from "../src/services/createRecommendationService.js";
import { selectHomeProducts } from "../src/pages/homeProductSelection.js";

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

test("Home renders API recommendations before selecting non-overlapping featured products", async () => {
  const home = await source("../src/pages/Home.jsx");
  assert.match(home, /Dành cho bạn/);
  assert.match(home, /selectHomeProducts\(catalogProducts, recommendations\)/);
  assert.match(home, /recommendedProducts\.map\(\(product\) => <ProductCard/);
  assert.match(home, /recommendationApi\.home/);
});

test("Home keeps the API's first four recommendations for responses of 10 or 6", () => {
  const catalog = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, isNew: true }));
  for (const count of [10, 6]) {
    const { recommendedProducts, featuredProducts } = selectHomeProducts(catalog, catalog.slice(0, count));
    assert.deepEqual(recommendedProducts.map(({ id }) => id), [1, 2, 3, 4]);
    assert.deepEqual(featuredProducts.map(({ id }) => id), [5, 6, 7, 8, 9, 10, 11, 12]);
  }
});

test("Home shows only two recommendations when the API returns two", () => {
  const catalog = Array.from({ length: 12 }, (_, index) => ({ id: index + 1 }));
  const { recommendedProducts, featuredProducts } = selectHomeProducts(catalog, catalog.slice(0, 2));
  assert.deepEqual(recommendedProducts.map(({ id }) => id), [1, 2]);
  assert.deepEqual(featuredProducts.map(({ id }) => id), [3, 4, 5, 6, 7, 8, 9, 10]);
});

test("Home never fills an empty recommendation response from the catalog", () => {
  const catalog = Array.from({ length: 10 }, (_, index) => ({ id: index + 1 }));
  const { recommendedProducts, featuredProducts } = selectHomeProducts(catalog, []);
  assert.deepEqual(recommendedProducts, []);
  assert.deepEqual(featuredProducts.map(({ id }) => id), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("Home preserves isNew priority and supplements featured products without overlap", () => {
  const catalog = Array.from({ length: 14 }, (_, index) => ({ id: index + 1, isNew: index < 8 }));
  const { recommendedProducts, featuredProducts } = selectHomeProducts(catalog, catalog.slice(0, 4));
  assert.deepEqual(featuredProducts.map(({ id }) => id), [5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(new Set([...recommendedProducts, ...featuredProducts].map(({ id }) => id)).size, 12);
});

test("Home recommendation loading, error and empty states cannot break featured catalog", async () => {
  const home = await source("../src/pages/Home.jsx");
  assert.match(home, /recommendationLoading \?/);
  assert.match(home, /recommendationError \?/);
  assert.match(home, /Chưa có thêm sản phẩm phù hợp để gợi ý/);
  assert.match(home, /controller\.abort\(\)/);
  assert.match(home, /featuredProducts\.filter/);
  assert.match(home, /grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4/);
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
