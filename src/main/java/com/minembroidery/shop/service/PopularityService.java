package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PopularityService {
    private final OrderItemRepository orderItems;

    public PopularityService(OrderItemRepository orderItems) {
        this.orderItems = orderItems;
    }

    /** COMPLETED order-item quantity, log-scaled and normalized within the supplied candidate population. */
    public Map<Long, Double> normalized(List<Product> candidates, LocalDateTime cutoffExclusive) {
        Map<Long, Long> counts = rawCounts(cutoffExclusive);
        double max = 0;
        Map<Long, Double> raw = new LinkedHashMap<>();
        for (Product product : candidates) {
            double value = Math.log1p(counts.getOrDefault(product.getId(), 0L));
            raw.put(product.getId(), value);
            max = Math.max(max, value);
        }
        Map<Long, Double> result = new LinkedHashMap<>();
        for (var entry : raw.entrySet()) result.put(entry.getKey(), max == 0 ? 0 : entry.getValue() / max);
        return result;
    }

    public Map<Long, Long> rawCounts(LocalDateTime cutoffExclusive) {
        Map<Long, Long> result = new LinkedHashMap<>();
        for (Object[] row : orderItems.completedPurchaseCountsBefore(cutoffExclusive)) {
            result.put((Long) row[0], ((Number) row[1]).longValue());
        }
        return result;
    }
}
