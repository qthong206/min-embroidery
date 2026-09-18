package com.minembroidery.shop.repository;

import com.minembroidery.shop.dto.CustomerOrderSummary;
import com.minembroidery.shop.entity.Order;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long>, JpaSpecificationExecutor<Order> {
    List<Order> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<Order> findByStatus(String status);
    List<Order> findAllByOrderByCreatedAtDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id")
    Optional<Order> findByIdWithLock(@Param("id") Long id);

    @Query("SELECT DISTINCT o FROM Order o LEFT JOIN FETCH o.items i LEFT JOIN FETCH i.product WHERE o.id IN :ids")
    List<Order> findAllByIdInWithItems(@Param("ids") List<Long> ids);

    @Query("SELECT o.user.id AS userId, " +
           "COUNT(o.id) AS orderCount, " +
           "SUM(CASE WHEN o.status = 'COMPLETED' THEN 1L ELSE 0L END) AS completedOrderCount, " +
           "COALESCE(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.totalAmount ELSE 0.0 END), 0.0) AS completedSpent " +
           "FROM Order o WHERE o.user.id IN :userIds GROUP BY o.user.id")
    List<CustomerOrderSummary> summarizeByUserIds(@Param("userIds") List<Long> userIds);
}