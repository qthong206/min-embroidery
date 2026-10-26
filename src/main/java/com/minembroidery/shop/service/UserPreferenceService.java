package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.UserBehaviorLog;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
public class UserPreferenceService {
    private final UserBehaviorLogRepository behaviorLogs;
    private final OrderItemRepository orderItems;
    private final ProductEmbeddingService embeddings;
    private final RecommendationProperties properties;

    public UserPreferenceService(UserBehaviorLogRepository behaviorLogs, OrderItemRepository orderItems,
                                 ProductEmbeddingService embeddings, RecommendationProperties properties) {
        this.behaviorLogs = behaviorLogs;
        this.orderItems = orderItems;
        this.embeddings = embeddings;
        this.properties = properties;
    }

    public Optional<double[]> weighted(Long userId, LocalDateTime cutoffExclusive) {
        return aggregate(userId, cutoffExclusive, true, false);
    }

    public Optional<double[]> simpleAverage(Long userId, LocalDateTime cutoffExclusive) {
        return aggregate(userId, cutoffExclusive, false, false);
    }

    public Optional<double[]> weightedTemporal(Long userId, LocalDateTime cutoffExclusive) {
        return aggregate(userId, cutoffExclusive, true, true);
    }

    public Optional<double[]> simpleAverageTemporal(Long userId, LocalDateTime cutoffExclusive) {
        return aggregate(userId, cutoffExclusive, false, true);
    }

    public Set<Long> purchasedProductIds(Long userId, LocalDateTime cutoffExclusive) {
        return purchasedProductIds(userId, cutoffExclusive, false);
    }

    public Set<Long> purchasedProductIdsTemporal(Long userId, LocalDateTime cutoffExclusive) {
        return purchasedProductIds(userId, cutoffExclusive, true);
    }

    private Set<Long> purchasedProductIds(Long userId, LocalDateTime cutoffExclusive, boolean temporal) {
        Set<Long> result = new LinkedHashSet<>();
        List<Object[]> rows = temporal
                ? orderItems.temporalCompletedPurchaseEventsBefore(userId, cutoffExclusive)
                : orderItems.completedPurchaseEventsBefore(userId, cutoffExclusive);
        for (Object[] row : rows) {
            result.add(((Product) row[0]).getId());
        }
        return result;
    }

    private Optional<double[]> aggregate(Long userId, LocalDateTime cutoff, boolean weighted, boolean temporal) {
        if (userId == null) return Optional.empty();
        List<Event> events = new ArrayList<>();
        for (UserBehaviorLog view : behaviorLogs.findBefore(userId, UserBehaviorLog.ActionType.VIEW,
                cutoff, PageRequest.of(0, 500))) {
            events.add(new Event(view.getProduct(), view.getCreatedAt(), properties.viewWeight(), 1));
        }
        List<Object[]> purchaseRows = temporal
                ? orderItems.temporalCompletedPurchaseEventsBefore(userId, cutoff)
                : orderItems.completedPurchaseEventsBefore(userId, cutoff);
        for (Object[] row : purchaseRows) {
            events.add(new Event((Product) row[0], (LocalDateTime) row[1], properties.purchaseWeight(),
                    ((Number) row[2]).intValue()));
        }
        if (events.isEmpty()) return Optional.empty();
        var vectors = embeddings.loadValid(events.stream().map(Event::product).toList());
        double[] sum = null;
        double totalWeight = 0;
        double lambda = Math.log(2) / properties.halfLifeDays();
        for (Event event : events) {
            double[] vector = vectors.get(event.product().getId());
            if (!VectorMath.isValid(vector)) continue;
            if (sum == null) sum = new double[vector.length];
            if (sum.length != vector.length) continue;
            double ageDays = Math.max(0, Duration.between(event.timestamp(), cutoff).toSeconds() / 86400.0);
            double effective = weighted
                    ? event.baseWeight() * event.quantity() * Math.exp(-lambda * ageDays)
                    : 1.0;
            for (int i = 0; i < vector.length; i++) sum[i] += effective * vector[i];
            totalWeight += effective;
        }
        if (sum == null || totalWeight <= 0) return Optional.empty();
        for (int i = 0; i < sum.length; i++) sum[i] /= totalWeight;
        return VectorMath.isValid(sum) ? Optional.of(sum) : Optional.empty();
    }

    private record Event(Product product, LocalDateTime timestamp, double baseWeight, int quantity) {}
}
