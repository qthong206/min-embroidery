package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.time.LocalDateTime;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
    List<OrderItem> findByOrderId(Long orderId);

    // Phục vụ module gợi ý sau này: sản phẩm nào hay được mua cùng nhau
    List<OrderItem> findByProductId(Long productId);
    boolean existsByProductId(Long productId);
    long countByOrderUserIdAndProductIdAndOrderStatus(Long userId, Long productId, String status);

    @Query("SELECT oi.product.id, oi.product.category.id, SUM(oi.quantity) " +
            "FROM OrderItem oi WHERE oi.order.user.id = :userId AND oi.order.status = 'COMPLETED' " +
            "GROUP BY oi.product.id, oi.product.category.id")
    List<Object[]> completedPurchasesByUser(@Param("userId") Long userId);

    @Query("SELECT oi.product.id, oi.product.category.id, SUM(oi.quantity) " +
            "FROM OrderItem oi WHERE oi.order.user.id = :userId AND oi.order.status = 'COMPLETED' " +
            "AND oi.order.createdAt < :cutoff GROUP BY oi.product.id, oi.product.category.id")
    List<Object[]> completedPurchasesByUserBefore(@Param("userId") Long userId,
                                                   @Param("cutoff") LocalDateTime cutoff);

    @Query("SELECT oi.product.id, SUM(oi.quantity) FROM OrderItem oi " +
            "WHERE oi.order.status = 'COMPLETED' GROUP BY oi.product.id")
    List<Object[]> completedPurchaseCounts();

    @Query("SELECT oi.product.id, SUM(oi.quantity) FROM OrderItem oi " +
            "WHERE oi.order.status = 'COMPLETED' AND oi.order.createdAt < :cutoff GROUP BY oi.product.id")
    List<Object[]> completedPurchaseCountsBefore(@Param("cutoff") LocalDateTime cutoff);

    @Query("SELECT p, oi.order.createdAt, oi.quantity FROM OrderItem oi JOIN oi.product p LEFT JOIN p.category " +
            "WHERE oi.order.user.id = :userId AND oi.order.status = 'COMPLETED' " +
            "AND oi.order.createdAt < :cutoff ORDER BY oi.order.createdAt DESC, oi.id DESC")
    List<Object[]> completedPurchaseEventsBefore(@Param("userId") Long userId,
                                                  @Param("cutoff") LocalDateTime cutoff);

    @Query("SELECT oi.order.user.id, oi.product.id, oi.order.createdAt FROM OrderItem oi " +
            "WHERE oi.order.user IS NOT NULL AND oi.order.status = 'COMPLETED' " +
            "ORDER BY oi.order.createdAt ASC, oi.id ASC")
    List<Object[]> allCompletedPurchaseEvents();

    // Strict offline temporal evaluation only. Runtime methods above intentionally keep their current semantics.
    @Query("SELECT oi.product.id, oi.product.category.id, SUM(oi.quantity) " +
            "FROM OrderItem oi WHERE oi.order.user.id = :userId AND oi.order.status = 'COMPLETED' " +
            "AND oi.order.completedAt < :cutoff GROUP BY oi.product.id, oi.product.category.id")
    List<Object[]> temporalCompletedPurchasesByUserBefore(@Param("userId") Long userId,
                                                           @Param("cutoff") LocalDateTime cutoff);

    @Query("SELECT oi.product.id, SUM(oi.quantity) FROM OrderItem oi " +
            "WHERE oi.order.status = 'COMPLETED' AND oi.order.completedAt < :cutoff GROUP BY oi.product.id")
    List<Object[]> temporalCompletedPurchaseCountsBefore(@Param("cutoff") LocalDateTime cutoff);

    @Query("SELECT p, oi.order.completedAt, oi.quantity FROM OrderItem oi JOIN oi.product p LEFT JOIN p.category " +
            "WHERE oi.order.user.id = :userId AND oi.order.status = 'COMPLETED' " +
            "AND oi.order.completedAt < :cutoff ORDER BY oi.order.completedAt DESC, oi.id DESC")
    List<Object[]> temporalCompletedPurchaseEventsBefore(@Param("userId") Long userId,
                                                          @Param("cutoff") LocalDateTime cutoff);

    // Includes NULL timestamps so evaluation can report excluded legacy items without inventing a date.
    @Query("SELECT oi.order.user.id, oi.product.id, oi.order.completedAt FROM OrderItem oi " +
            "WHERE oi.order.user IS NOT NULL AND oi.order.status = 'COMPLETED' " +
            "ORDER BY oi.order.completedAt ASC, oi.id ASC")
    List<Object[]> allCompletedPurchaseEventsForTemporalEvaluation();
}
