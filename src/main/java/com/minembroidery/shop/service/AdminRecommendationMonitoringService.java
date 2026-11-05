package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.dto.AdminAiMonitoringResponse.*;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.repository.ProductEmbeddingRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class AdminRecommendationMonitoringService {
    private static final int BATCH_SIZE = 100;
    private final UserBehaviorLogRepository behaviors;
    private final ProductEmbeddingRepository embeddings;
    private final ProductEmbeddingService validator;
    private final RecommendationProperties properties;
    private final OrderRepository orders;

    public AdminRecommendationMonitoringService(UserBehaviorLogRepository behaviors,
            ProductEmbeddingRepository embeddings, ProductEmbeddingService validator,
            RecommendationProperties properties, OrderRepository orders) {
        this.behaviors = behaviors;
        this.embeddings = embeddings;
        this.validator = validator;
        this.properties = properties;
        this.orders = orders;
    }

    public RecommendationOverview overview(int days, int top) {
        return overviewAt(days, top, LocalDateTime.now());
    }

    RecommendationOverview overviewAt(int days, int top, LocalDateTime until) {
        if (days < 1 || days > 365 || top < 1 || top > 50) {
            throw new ChatbotException(400, "VALIDATION_ERROR",
                    "Khoảng thời gian phải từ 1 đến 365 ngày; số sản phẩm từ 1 đến 50.");
        }
        LocalDateTime from = until.minusDays(days);
        var period = counts(behaviors.countsInPeriod(from, until), behaviors.distinctUsersInPeriod(from, until));
        var allTime = counts(behaviors.countsAllTime(), behaviors.distinctUsersAllTime());
        var topProducts = behaviors.topViewedInPeriod(UserBehaviorLog.ActionType.VIEW, from, until,
                PageRequest.of(0, top)).stream().map(row -> new MetricItem(
                        ((Number) row[0]).longValue(), (String) row[1], ((Number) row[2]).longValue())).toList();
        var config = new RecommendationConfig(properties.provider(), properties.model(), properties.version(),
                properties.purchaseMinimumSimilarity(), properties.alpha(), properties.beta(),
                properties.viewWeight(), properties.purchaseWeight(), properties.halfLifeDays());
        return new RecommendationOverview(days, top, from, until, period, allTime,
                embeddingStatus(), topProducts, config, new CompletedOrderCounts(
                        orders.countCompletedInPeriod(from, until), orders.countByStatus("COMPLETED")));
    }

    private BehaviorCounts counts(List<Object[]> rows, long distinctUsers) {
        long views = 0, purchases = 0;
        for (Object[] row : rows) {
            if (row[0] == UserBehaviorLog.ActionType.VIEW) views = ((Number) row[1]).longValue();
            if (row[0] == UserBehaviorLog.ActionType.PURCHASE) purchases = ((Number) row[1]).longValue();
        }
        return new BehaviorCounts(views, purchases, distinctUsers);
    }

    private EmbeddingStatus embeddingStatus() {
        long active = embeddings.countActiveProducts(), valid = 0, stale = 0, missing = 0, after = 0;
        while (true) {
            var batch = embeddings.activeStatusBatch(after, PageRequest.of(0, BATCH_SIZE));
            if (batch.isEmpty()) break;
            for (var row : batch) {
                after = row.getProductId();
                if (row.getEmbeddingId() == null) { missing++; continue; }
                // Unmanaged objects: no full entities or growing JPA first-level cache.
                Product product = new Product(); product.setName(row.getProductName());
                product.setDescription(row.getDescription());
                if (row.getCategoryName() != null) {
                    Category category = new Category(); category.setName(row.getCategoryName());
                    product.setCategory(category);
                }
                ProductEmbedding stored = new ProductEmbedding(); stored.setEmbedding(row.getVector());
                stored.setModelName(row.getModel()); stored.setEmbeddingVersion(row.getVersion());
                stored.setContentHash(row.getHash()); stored.setEmbeddingDimension(row.getDimension());
                if (validator.isValidForCurrentProduct(product, stored)) valid++; else stale++;
            }
            if (batch.size() < BATCH_SIZE) break;
        }
        return new EmbeddingStatus(active, valid, stale, missing);
    }
}
