package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.ProductRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class RecommendationCandidateService {
    private final ProductRepository products;

    public RecommendationCandidateService(ProductRepository products) {
        this.products = products;
    }

    /** Current catalog is small, so scanning all active/in-stock products is deliberate. */
    public List<Product> eligible(Long excludedProductId) {
        return products.findRecommendable().stream()
                .filter(product -> excludedProductId == null || !excludedProductId.equals(product.getId()))
                .toList();
    }
}
