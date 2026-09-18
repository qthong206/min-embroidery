package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ProductRecommendation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProductRecommendationRepository extends JpaRepository<ProductRecommendation, Long> {
    List<ProductRecommendation> findByProductIdOrderByScoreDesc(Long productId);
    boolean existsByProductId(Long productId);
    boolean existsByRecommendedProductId(Long recommendedProductId);
}