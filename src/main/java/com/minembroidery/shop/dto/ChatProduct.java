package com.minembroidery.shop.dto;

public record ChatProduct(Long id, String name, String mainImage, Double price, String categoryName, Integer stock) {
    public static ChatProduct from(ProductResponse product) {
        return new ChatProduct(product.getId(), product.getName(), product.getMainImage(),
                product.getPrice(), product.getCategoryName(), product.getStock());
    }
}
