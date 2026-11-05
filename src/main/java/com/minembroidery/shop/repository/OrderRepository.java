package com.minembroidery.shop.repository;

import com.minembroidery.shop.dto.CustomerOrderSummary;
import com.minembroidery.shop.entity.Order;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long>, JpaSpecificationExecutor<Order> {
    @Query("SELECT COUNT(o) FROM Order o WHERE o.status = 'COMPLETED' AND o.completedAt >= :from AND o.completedAt < :until")
    long countCompletedInPeriod(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until);

    long countByStatus(String status);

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

    @Query("SELECT o.status, COUNT(o.id) FROM Order o WHERE o.createdAt >= :start AND o.createdAt <= :end GROUP BY o.status")
    List<Object[]> countOrdersByStatusBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT COALESCE(SUM(o.totalAmount), 0.0) FROM Order o WHERE o.status = 'COMPLETED' AND o.createdAt >= :start AND o.createdAt <= :end")
    Double getCompletedRevenueBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT FUNCTION('DATE', o.createdAt), SUM(o.totalAmount) FROM Order o WHERE o.status = 'COMPLETED' AND o.createdAt >= :start AND o.createdAt <= :end GROUP BY FUNCTION('DATE', o.createdAt)")
    List<Object[]> getDailyCompletedRevenueBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT p.id, p.name, SUM(oi.quantity), SUM(oi.price * oi.quantity) " +
           "FROM OrderItem oi " +
           "JOIN oi.order o " +
           "JOIN oi.product p " +
           "WHERE o.status = 'COMPLETED' AND o.createdAt >= :start AND o.createdAt <= :end " +
           "GROUP BY p.id, p.name " +
           "ORDER BY SUM(oi.quantity) DESC, p.id ASC")
    List<Object[]> getTopProductsBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end, Pageable pageable);
}
