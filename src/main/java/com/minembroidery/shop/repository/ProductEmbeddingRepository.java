package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ProductEmbedding;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.Collection;
import java.util.List;

public interface ProductEmbeddingRepository extends JpaRepository<ProductEmbedding, Long> {
    Optional<ProductEmbedding> findByProductId(Long productId);
    List<ProductEmbedding> findByProductIdIn(Collection<Long> productIds);
    boolean existsByProductId(Long productId);
}
