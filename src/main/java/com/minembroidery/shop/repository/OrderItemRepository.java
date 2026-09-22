package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
    List<OrderItem> findByOrderId(Long orderId);

    // Phục vụ module gợi ý sau này: sản phẩm nào hay được mua cùng nhau
    List<OrderItem> findByProductId(Long productId);
    boolean existsByProductId(Long productId);
    long countByOrderUserIdAndProductIdAndOrderStatus(Long userId, Long productId, String status);
}
