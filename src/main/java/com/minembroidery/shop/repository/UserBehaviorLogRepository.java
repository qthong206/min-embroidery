package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.UserBehaviorLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;

public interface UserBehaviorLogRepository extends JpaRepository<UserBehaviorLog, Long> {
    List<UserBehaviorLog> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<UserBehaviorLog> findBySessionIdOrderByCreatedAtDesc(String sessionId);
    boolean existsByProductId(Long productId);
    boolean existsByUserIdAndProductIdAndActionTypeAndCreatedAtAfter(Long userId, Long productId,
            UserBehaviorLog.ActionType actionType, LocalDateTime createdAt);
    List<UserBehaviorLog> findTop50ByUserIdAndActionTypeOrderByCreatedAtDescIdDesc(Long userId,
            UserBehaviorLog.ActionType actionType);
}
