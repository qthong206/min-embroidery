package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.UserBehaviorLog;
import com.minembroidery.shop.exception.ProductException;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import com.minembroidery.shop.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Small, explainable hybrid ranker: category affinity + recent views + completed purchases + popularity. */
@Service
public class RecommendationService {
    private static final int MAX_RESULTS = 24;

    private final ProductRepository products;
    private final OrderItemRepository orderItems;
    private final UserBehaviorLogRepository behaviorLogs;
    private final UserRepository users;
    private final ProductService productService;

    public RecommendationService(ProductRepository products, OrderItemRepository orderItems,
                                 UserBehaviorLogRepository behaviorLogs, UserRepository users,
                                 ProductService productService) {
        this.products = products;
        this.orderItems = orderItems;
        this.behaviorLogs = behaviorLogs;
        this.users = users;
        this.productService = productService;
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> recommend(Long userId, Long currentProductId, int requestedLimit) {
        Product current = null;
        if (currentProductId != null) {
            current = products.findById(currentProductId)
                    .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
            if (!Boolean.TRUE.equals(current.getIsActive())) {
                throw new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm.");
            }
        }

        Map<Long, Long> popularity = new HashMap<>();
        for (Object[] row : orderItems.completedPurchaseCounts()) {
            popularity.put((Long) row[0], ((Number) row[1]).longValue());
        }

        Map<Long, Long> purchasedCategories = new HashMap<>();
        Map<Long, Long> purchasedProducts = new HashMap<>();
        Map<Long, Long> viewedCategories = new HashMap<>();
        Map<Long, Long> viewedProducts = new HashMap<>();
        if (userId != null) {
            for (Object[] row : orderItems.completedPurchasesByUser(userId)) {
                long quantity = ((Number) row[2]).longValue();
                purchasedProducts.merge((Long) row[0], quantity, Long::sum);
                if (row[1] != null) purchasedCategories.merge((Long) row[1], quantity, Long::sum);
            }
            List<UserBehaviorLog> views = behaviorLogs
                    .findTop50ByUserIdAndActionTypeOrderByCreatedAtDescIdDesc(userId, UserBehaviorLog.ActionType.VIEW);
            for (int index = 0; index < views.size(); index++) {
                Product viewed = views.get(index).getProduct();
                long recencyWeight = Math.max(1, 5 - index / 10);
                viewedProducts.merge(viewed.getId(), recencyWeight, Long::sum);
                if (viewed.getCategory() != null) {
                    viewedCategories.merge(viewed.getCategory().getId(), recencyWeight, Long::sum);
                }
            }
        }

        Long currentCategory = current != null && current.getCategory() != null ? current.getCategory().getId() : null;
        int limit = Math.max(1, Math.min(requestedLimit, MAX_RESULTS));
        return products.findRecommendable().stream()
                .filter(product -> !product.getId().equals(currentProductId))
                .sorted(Comparator.<Product>comparingLong(product -> score(product, currentCategory, popularity,
                        purchasedCategories, purchasedProducts, viewedCategories, viewedProducts)).reversed()
                        .thenComparing(Product::getId, Comparator.reverseOrder()))
                .limit(limit)
                .map(productService::toResponse)
                .toList();
    }

    private long score(Product product, Long currentCategory, Map<Long, Long> popularity,
                       Map<Long, Long> purchasedCategories, Map<Long, Long> purchasedProducts,
                       Map<Long, Long> viewedCategories, Map<Long, Long> viewedProducts) {
        Long categoryId = product.getCategory() == null ? null : product.getCategory().getId();
        long score = Math.min(popularity.getOrDefault(product.getId(), 0L), 100L) * 3;
        if (categoryId != null) {
            if (categoryId.equals(currentCategory)) score += 100;
            score += Math.min(purchasedCategories.getOrDefault(categoryId, 0L), 10L) * 30;
            score += Math.min(viewedCategories.getOrDefault(categoryId, 0L), 30L) * 8;
        }
        score += Math.min(viewedProducts.getOrDefault(product.getId(), 0L), 20L) * 2;
        if (purchasedProducts.containsKey(product.getId())) score -= 20;
        return score;
    }

    @Transactional
    public void recordView(Long userId, Long productId) {
        Product product = products.findById(productId)
                .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
        if (!Boolean.TRUE.equals(product.getIsActive())) {
            throw new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm.");
        }
        LocalDateTime now = LocalDateTime.now();
        if (behaviorLogs.existsByUserIdAndProductIdAndActionTypeAndCreatedAtAfter(userId, productId,
                UserBehaviorLog.ActionType.VIEW, now.minusMinutes(10))) return;
        UserBehaviorLog view = new UserBehaviorLog();
        view.setUser(users.getReferenceById(userId));
        view.setProduct(product);
        view.setActionType(UserBehaviorLog.ActionType.VIEW);
        view.setCreatedAt(now);
        behaviorLogs.save(view);
    }
}
