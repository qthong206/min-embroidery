package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.UserBehaviorLog;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Exact extracted pre-AI ranker, retained for runtime fallback and offline baseline evaluation. */
@Service
public class RuleBasedRecommendationBaseline {
    private final OrderItemRepository orderItems;
    private final UserBehaviorLogRepository behaviorLogs;

    public RuleBasedRecommendationBaseline(OrderItemRepository orderItems, UserBehaviorLogRepository behaviorLogs) {
        this.orderItems = orderItems;
        this.behaviorLogs = behaviorLogs;
    }

    public List<Product> rank(Long userId, Product current, List<Product> candidates,
                              LocalDateTime cutoffExclusive, int limit) {
        return rank(userId, current, candidates, cutoffExclusive, limit, false);
    }

    public List<Product> rankTemporal(Long userId, Product current, List<Product> candidates,
                                      LocalDateTime cutoffExclusive, int limit) {
        return rank(userId, current, candidates, cutoffExclusive, limit, true);
    }

    private List<Product> rank(Long userId, Product current, List<Product> candidates,
                               LocalDateTime cutoffExclusive, int limit, boolean temporal) {
        Map<Long, Long> popularity = new HashMap<>();
        List<Object[]> popularityRows = temporal
                ? orderItems.temporalCompletedPurchaseCountsBefore(cutoffExclusive)
                : orderItems.completedPurchaseCountsBefore(cutoffExclusive);
        for (Object[] row : popularityRows) {
            popularity.put((Long) row[0], ((Number) row[1]).longValue());
        }
        Map<Long, Long> purchasedCategories = new HashMap<>();
        Map<Long, Long> purchasedProducts = new HashMap<>();
        Map<Long, Long> viewedCategories = new HashMap<>();
        Map<Long, Long> viewedProducts = new HashMap<>();
        if (userId != null) {
            List<Object[]> purchaseRows = temporal
                    ? orderItems.temporalCompletedPurchasesByUserBefore(userId, cutoffExclusive)
                    : orderItems.completedPurchasesByUserBefore(userId, cutoffExclusive);
            for (Object[] row : purchaseRows) {
                long quantity = ((Number) row[2]).longValue();
                purchasedProducts.merge((Long) row[0], quantity, Long::sum);
                if (row[1] != null) purchasedCategories.merge((Long) row[1], quantity, Long::sum);
            }
            List<UserBehaviorLog> views = behaviorLogs.findBefore(userId, UserBehaviorLog.ActionType.VIEW,
                    cutoffExclusive, PageRequest.of(0, 50));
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
        return candidates.stream()
                .sorted(Comparator.<Product>comparingLong(product -> score(product, currentCategory, popularity,
                                purchasedCategories, purchasedProducts, viewedCategories, viewedProducts)).reversed()
                        .thenComparing(Product::getId, Comparator.reverseOrder()))
                .limit(limit).toList();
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
}
