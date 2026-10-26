export function selectHomeProducts(catalogProducts, recommendations) {
    const recommendedProducts = recommendations.slice(0, 4).filter((product) => product?.id != null);
    const recommendedIds = new Set(recommendedProducts.map((product) => product.id));
    const newProducts = catalogProducts.filter((product) => product?.isNew);
    const preferredFeatured = newProducts.length >= 8 ? newProducts : catalogProducts;
    const featuredProducts = [];
    const featuredIds = new Set();

    for (const product of [...preferredFeatured, ...catalogProducts]) {
        if (product?.id == null || recommendedIds.has(product.id) || featuredIds.has(product.id)) continue;
        featuredProducts.push(product);
        featuredIds.add(product.id);
        if (featuredProducts.length === 8) break;
    }

    return { featuredProducts, recommendedProducts };
}
