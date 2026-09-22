package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {
    List<Review> findByProductIdOrderByCreatedAtDesc(Long productId);
    List<Review> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Review> findByUserIdAndProductId(Long userId, Long productId);
    boolean existsByProductId(Long productId);
}
