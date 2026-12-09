// Reuse the catalogue already loaded by Home: no per-category requests.
// Choose the first visible product by ID, independent of API response order.
export function selectCategoryImages(products) {
    const firstProducts = new Map();
    for (const product of products) {
        if (product?.categoryId == null || product.isActive === false || !product.mainImage?.trim()) continue;
        const first = firstProducts.get(product.categoryId);
        if (!first || product.id < first.id) firstProducts.set(product.categoryId, product);
    }
    return new Map([...firstProducts].map(([id, product]) => [id, product.mainImage]));
}
