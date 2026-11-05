package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.UserBehaviorLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserBehaviorLogRepository extends JpaRepository<UserBehaviorLog, Long> {
    List<UserBehaviorLog> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<UserBehaviorLog> findBySessionIdOrderByCreatedAtDesc(String sessionId);
    boolean existsByProductId(Long productId);
    boolean existsByUserIdAndProductIdAndActionTypeAndCreatedAtAfter(Long userId, Long productId,
            UserBehaviorLog.ActionType actionType, LocalDateTime createdAt);
    List<UserBehaviorLog> findTop50ByUserIdAndActionTypeOrderByCreatedAtDescIdDesc(Long userId,
            UserBehaviorLog.ActionType actionType);
    @Query("select b from UserBehaviorLog b join fetch b.product p left join fetch p.category "
            + "where b.user.id = :userId and b.actionType = :action and b.createdAt < :cutoff "
            + "order by b.createdAt desc, b.id desc")
    List<UserBehaviorLog> findBefore(@Param("userId") Long userId,
                                     @Param("action") UserBehaviorLog.ActionType action,
                                     @Param("cutoff") LocalDateTime cutoff, Pageable pageable);
    @Query("select b.actionType, count(b) from UserBehaviorLog b "
            + "where b.createdAt >= :from and b.createdAt < :until group by b.actionType")
    List<Object[]> countsInPeriod(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until);

    @Query("select b.actionType, count(b) from UserBehaviorLog b group by b.actionType")
    List<Object[]> countsAllTime();

    @Query("select count(distinct b.user.id) from UserBehaviorLog b "
            + "where b.createdAt >= :from and b.createdAt < :until")
    long distinctUsersInPeriod(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until);

    @Query("select count(distinct b.user.id) from UserBehaviorLog b")
    long distinctUsersAllTime();

    @Query("select b.product.id, b.product.name, count(b) from UserBehaviorLog b "
            + "where b.actionType = :action and b.createdAt >= :from and b.createdAt < :until "
            + "group by b.product.id, b.product.name order by count(b) desc, b.product.id asc")
    List<Object[]> topViewedInPeriod(@Param("action") UserBehaviorLog.ActionType action,
            @Param("from") LocalDateTime from, @Param("until") LocalDateTime until, Pageable pageable);

    long countByActionType(UserBehaviorLog.ActionType actionType);
    @Query("select b.product.id, b.product.name, count(b) from UserBehaviorLog b "
            + "where b.actionType = :action group by b.product.id, b.product.name "
            + "order by count(b) desc, b.product.id asc")
    List<Object[]> topViewedProducts(@Param("action") UserBehaviorLog.ActionType action, Pageable pageable);
    @Query("select b.product.category.id, b.product.category.name, count(b) from UserBehaviorLog b "
            + "where b.actionType = :action and b.product.category is not null "
            + "group by b.product.category.id, b.product.category.name "
            + "order by count(b) desc, b.product.category.id asc")
    List<Object[]> topViewedCategories(@Param("action") UserBehaviorLog.ActionType action, Pageable pageable);
}
