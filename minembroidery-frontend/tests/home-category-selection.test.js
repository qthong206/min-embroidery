import test from "node:test";
import assert from "node:assert/strict";
import { selectCategoryImages } from "../src/pages/homeCategorySelection.js";

test("category fallback uses the first active product with an image in ID order", () => {
    const products = [
        { id: 8, categoryId: 1, mainImage: "/later.webp" },
        { id: 1, categoryId: 1, mainImage: "/hidden.webp", isActive: false },
        { id: 2, categoryId: 1, mainImage: " " },
        { id: 3, categoryId: 1, mainImage: "/first.webp", isActive: true },
        { id: 4, categoryId: 2, mainImage: "/other.webp" },
        { id: 5, mainImage: "/uncategorized.webp" },
    ];
    assert.deepEqual([...selectCategoryImages(products)], [[1, "/first.webp"], [2, "/other.webp"]]);
    assert.equal(selectCategoryImages(products).get(3), undefined);
    assert.equal(products[0].id, 8);
});
