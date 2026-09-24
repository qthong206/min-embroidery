package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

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

    @Query("SELECT oi.product.id, SUM(oi.quantity) FROM OrderItem oi " +
            "WHERE oi.order.status = 'COMPLETED' GROUP BY oi.product.id")
    List<Object[]> completedPurchaseCounts();
}
