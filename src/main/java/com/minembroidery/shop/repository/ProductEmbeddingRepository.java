package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ProductEmbedding;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ProductEmbeddingRepository extends JpaRepository<ProductEmbedding, Long> {
    Optional<ProductEmbedding> findByProductId(Long productId);
    boolean existsByProductId(Long productId);
}