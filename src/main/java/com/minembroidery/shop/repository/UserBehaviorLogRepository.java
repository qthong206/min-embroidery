package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.UserBehaviorLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface UserBehaviorLogRepository extends JpaRepository<UserBehaviorLog, Long> {
    List<UserBehaviorLog> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<UserBehaviorLog> findBySessionIdOrderByCreatedAtDesc(String sessionId);
    boolean existsByProductId(Long productId);
}