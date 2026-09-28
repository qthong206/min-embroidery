import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("AdminLayout scopes scrolling to the shared content viewport", async () => {
  const layout = await source("src/pages/admin/AdminLayout.jsx");
  assert.match(layout, /h-dvh overflow-hidden/);
  assert.match(layout, /document\.body\.style\.overflow = "hidden"/);
  assert.match(layout, /data-admin-scroll-container/);
  assert.match(layout, /min-h-0[\s\S]*overflow-y-auto overscroll-contain/);
  assert.match(layout, /lg:overflow-hidden/);
});

test("shared AdminModal portals over the viewport and locks only admin content", async () => {
  const modal = await source("src/components/AdminModal.jsx");
  assert.match(modal, /createPortal\(modal, document\.body\)/);
  assert.match(modal, /fixed inset-0 z-\[100\]/);
  assert.match(modal, /bg-white\/40/);
  assert.match(modal, /backdrop-blur-\[3px\]/);
  assert.match(modal, /\[data-admin-scroll-container\]/);
  assert.match(modal, /scrollContainer\.style\.overflow = "hidden"/);
  assert.match(modal, /event\.key === "Escape"/);
});

test("all Admin pages with overlays reuse AdminModal without dark backdrops", async () => {
  const paths = [
    "src/pages/AdminOrders.jsx",
    "src/pages/admin/AdminProducts.jsx",
    "src/pages/admin/AdminCategories.jsx",
    "src/pages/admin/AdminCustomers.jsx",
    "src/pages/admin/AdminExpenses.jsx",
  ];
  for (const path of paths) {
    const page = await source(path);
    assert.match(page, /<AdminModal/);
    assert.doesNotMatch(page, /bg-black\/40|bg-\[#332E29\]\/40/);
  }
});
