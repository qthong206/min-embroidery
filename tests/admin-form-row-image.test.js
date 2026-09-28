import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAdminProductService } from "../src/services/createAdminProductService.js";
import {
  appendProductImageFiles,
  applyUploadedImageUrls,
  existingProductImages,
  removeProductImage,
  resolveProductImagePayload,
  selectMainProductImage,
  validateProductImageFile,
} from "../src/services/productImageSelection.js";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const imageFile = (name, type = "image/jpeg", size = 1024) => ({ name, type, size });

test("AutoGrowTextarea grows from content without changing controlled value", async () => {
  const [component, products, categories, expenses] = await Promise.all([
    source("src/components/AutoGrowTextarea.jsx"),
    source("src/pages/admin/AdminProducts.jsx"),
    source("src/pages/admin/AdminCategories.jsx"),
    source("src/pages/admin/AdminExpenses.jsx"),
  ]);
  assert.match(component, /style\.height = "auto"/);
  assert.match(component, /element\.scrollHeight/);
  assert.match(component, /value=\{value\}/);
  assert.match(component, /overflow-y-hidden/);
  assert.equal((products.match(/<AutoGrowTextarea/g) || []).length, 3);
  assert.match(categories, /<AutoGrowTextarea/);
  assert.match(expenses, /<AutoGrowTextarea/);
});

test("product image selection supports multiple files, one main image and removal", () => {
  const first = imageFile("first.jpg");
  const second = imageFile("second.webp", "image/webp");
  const result = appendProductImageFiles([], [first, second], (file) => `blob:${file.name}`);
  assert.equal(result.error, null);
  assert.equal(result.images.length, 2);
  assert.equal(result.images[0].isMain, true);

  const selected = selectMainProductImage(result.images, result.images[1].id);
  assert.deepEqual(selected.map((image) => image.isMain), [false, true]);

  const remaining = removeProductImage(selected, selected[1].id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].isMain, true);
});

test("product edit keeps old images and merges uploaded URLs without loss", () => {
  const existing = existingProductImages({
    mainImage: "/api/product-images/main.jpg",
    subImages: ["/api/product-images/sub.png"],
  });
  const withNew = appendProductImageFiles(existing, [imageFile("new.png", "image/png")], () => "blob:new").images;
  const materialized = applyUploadedImageUrls(withNew, ["/api/product-images/new.png"]);
  const payload = resolveProductImagePayload(materialized, []);

  assert.equal(payload.mainImage, "/api/product-images/main.jpg");
  assert.deepEqual(payload.subImages, ["/api/product-images/sub.png", "/api/product-images/new.png"]);
  assert.equal(materialized.every((image) => image.file === null), true);
});

test("invalid image MIME, empty file and oversized image are blocked", () => {
  assert.equal(validateProductImageFile(imageFile("script.exe", "application/x-msdownload")), "Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.");
  assert.equal(validateProductImageFile(imageFile("empty.png", "image/png", 0)), "Tệp ảnh không được để trống.");
  assert.equal(validateProductImageFile(imageFile("large.png", "image/png", 5 * 1024 * 1024 + 1)), "Mỗi ảnh sản phẩm không được vượt quá 5MB.");
});

test("admin product service uploads files as multipart form data", async () => {
  const calls = [];
  const service = createAdminProductService({
    post: async (url, body) => {
      calls.push({ url, body });
      return { data: { urls: ["/api/product-images/a.jpg", "/api/product-images/b.png"] } };
    },
  });
  const files = [new Blob(["a"], { type: "image/jpeg" }), new Blob(["b"], { type: "image/png" })];
  const urls = await service.uploadImages(files);

  assert.equal(calls[0].url, "/admin/product-images");
  assert.equal(calls[0].body instanceof FormData, true);
  assert.deepEqual(urls, ["/api/product-images/a.jpg", "/api/product-images/b.png"]);
});

test("product and order rows expose click and keyboard detail without URL image fields", async () => {
  const [products, orders] = await Promise.all([
    source("src/pages/admin/AdminProducts.jsx"),
    source("src/pages/AdminOrders.jsx"),
  ]);
  assert.match(products, /aria-label={`Xem chi tiết sản phẩm/);
  assert.match(products, /event\.target\.closest\("button, a, input, select, textarea"\)/);
  assert.match(products, /event\.stopPropagation\(\); handleOpenEdit/);
  assert.match(products, /event\.stopPropagation\(\); handleOpenDelete/);
  assert.match(products, /<ProductDetailModal/);
  assert.doesNotMatch(products, /Đường dẫn ảnh chính|Mỗi dòng một URL|subImagesText/);

  assert.match(orders, /aria-label={`Xem chi tiết đơn hàng/);
  assert.match(orders, /event\.target\.closest\("button, a, input, select, textarea"\)/);
  assert.doesNotMatch(orders, />Chi tiết<|Xem chi tiết đơn hàng<\/button>/);
});
