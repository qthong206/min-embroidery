import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("customer typography uses only Inter and Cormorant Garamond", async () => {
  const [html, css] = await Promise.all([source("index.html"), source("src/index.css")]);
  assert.match(html, /family=Cormorant\+Garamond[^"]*family=Inter/);
  assert.match(css, /--font-sans: "Inter"/);
  assert.match(css, /--font-serif: "Cormorant Garamond"/);
});

test("Header brand is a semantic link to Home", async () => {
  const header = await source("src/components/Header.jsx");
  assert.match(header, /<Link to="\/" aria-label="MIN EMBROIDERY — về trang chủ"/);
  assert.doesNotMatch(header, /<div onClick=\{\(\) => navigate\("\/"\)\}/);
});

test("Home hero removes repeated eyebrow and keeps distinct CTAs", async () => {
  const home = await source("src/pages/Home.jsx");
  assert.doesNotMatch(home, /MIN EMBROIDERY · THỦ CÔNG/);
  assert.match(home, /Tranh thêu & quà tặng thủ công/);
  assert.match(home, /whitespace-nowrap">đường kim/);
  assert.match(home, /Khám phá bộ sưu tập/);
  assert.match(home, /bg-\[#849CA9\]/);
  assert.match(home, /Xem sản phẩm nổi bật/);
  assert.match(home, /border-\[#6F5847\]/);
  assert.match(home, /bg-\[#F8F3EC\]/);
});

test("ProductList starts with compact search and filter instead of a page hero", async () => {
  const page = await source("src/pages/ProductList.jsx");
  for (const removed of ["Bộ sưu tập thủ công", "Tìm một món quà mang dấu ấn riêng"]) {
    assert.doesNotMatch(page, new RegExp(removed));
  }
  assert.doesNotMatch(page, /tracking-\[0\.3em\][^\n]*>Sản phẩm</);
  assert.match(page, /aria-label="Tìm kiếm và lọc sản phẩm"/);
  assert.match(page, /Tất cả sản phẩm/);
  assert.match(page, /filteredProducts\.length} sản phẩm/);
  assert.match(page, /<ProductCard/);
});

test("ProductCard metadata and product information use sans typography", async () => {
  const card = await source("src/components/ProductCard.jsx");
  assert.match(card, /<h3 className="[^"]*font-sans/);
  assert.doesNotMatch(card, /<h3 className="[^"]*font-serif/);
});
