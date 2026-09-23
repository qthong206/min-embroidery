import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildProductSearchUrl, createProductSearchService } from "../src/services/createProductSearchService.js";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("search input is kept only on the product listing page", async () => {
  const [header, home, productList] = await Promise.all([
    source("../src/components/Header.jsx"),
    source("../src/pages/Home.jsx"),
    source("../src/pages/ProductList.jsx"),
  ]);
  assert.doesNotMatch(header, /HeaderSearch|buildProductSearchUrl|aria-label="Tìm kiếm sản phẩm"/);
  assert.doesNotMatch(home, /handleSearch|placeholder="Tìm sản phẩm\.\.\."/);
  assert.match(productList, /placeholder="Tìm sản phẩm\.\.\."/);
});

test("Header balances the brand and account actions without a search column", async () => {
  const header = await source("../src/components/Header.jsx");
  assert.match(header, /flex items-center justify-between/);
  assert.match(header, /flex items-center ml-auto/);
  assert.doesNotMatch(header, /grid-cols-\[/);
});

test("Header account menu uses the shared outline icon system", async () => {
  const header = await source("../src/components/Header.jsx");
  for (const icon of ["UserIcon", "PackageIcon", "SettingsIcon", "LogOutIcon"]) {
    assert.match(header, new RegExp(`<${icon}`));
  }
  assert.doesNotMatch(header, /[👤📦⚙🔍]/u);
});

test("search URL contains the trimmed keyword", () => {
  assert.equal(buildProductSearchUrl("  tranh thêu  "), "/products?keyword=tranh+th%C3%AAu");
});

test("Product page reads keyword from URL query params", async () => {
  const hook = await source("../src/hooks/useProductFilter.js");
  assert.match(hook, /searchParams\.get\("keyword"\)/);
});

test("product API sends the canonical keyword parameter", async () => {
  let request;
  const service = createProductSearchService({
    get: async (url, config) => { request = { url, config }; return { data: [{ id: 1 }] }; },
  });
  const result = await service.getProducts({ keyword: "  hoa sen ", categoryId: 9 });
  assert.deepEqual(request, { url: "/products", config: { params: { keyword: "hoa sen", categoryId: 9 } } });
  assert.deepEqual(result, [{ id: 1 }]);
});

test("results page renders ProductCard and result count", async () => {
  const page = await source("../src/pages/ProductList.jsx");
  assert.match(page, /<ProductCard/);
  assert.match(page, /filteredProducts\.length.*sản phẩm/);
});

test("results page has a clear empty state", async () => {
  const page = await source("../src/pages/ProductList.jsx");
  assert.match(page, /Không tìm thấy sản phẩm phù hợp/);
});

test("results page has loading, error and retry states", async () => {
  const page = await source("../src/pages/ProductList.jsx");
  assert.match(page, /Đang tải sản phẩm/);
  assert.match(page, /onClick={retry}/);
  assert.match(page, /Thử lại/);
});

test("clear search removes keyword but keeps product listing route", () => {
  assert.equal(buildProductSearchUrl("", "?keyword=hoa"), "/products");
});

test("search preserves existing category filter on product page", () => {
  assert.equal(
    buildProductSearchUrl("tranh", "?category=Tranh+th%C3%AAu", true),
    "/products?category=Tranh+th%C3%AAu&keyword=tranh"
  );
});

test("stale product responses are guarded by request identity", async () => {
  const hook = await source("../src/hooks/useProductFilter.js");
  assert.match(hook, /currentRequest === requestId\.current/);
  assert.match(hook, /productSearchApi\.getProducts\(\{ keyword, categoryId: selectedCat\?\.id \}\)/);
});

test("empty API payload is normalized to an empty result list", async () => {
  const service = createProductSearchService({ get: async () => ({ data: null }) });
  assert.deepEqual(await service.getProducts({ keyword: "x" }), []);
});
