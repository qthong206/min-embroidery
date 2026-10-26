package com.minembroidery.shop.recommendation;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.UserBehaviorLog;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import com.minembroidery.shop.service.ProductEmbeddingService;
import com.minembroidery.shop.service.UserPreferenceService;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;

class UserPreferenceServiceTests {
    private final UserBehaviorLogRepository behaviors = mock(UserBehaviorLogRepository.class);
    private final OrderItemRepository orders = mock(OrderItemRepository.class);
    private final ProductEmbeddingService embeddings = mock(ProductEmbeddingService.class);
    private final RecommendationProperties properties = new RecommendationProperties(
            "openai", "model", "v1", 1, 3, 30, 0.85, 0.15, 0.90);
    private final UserPreferenceService service = new UserPreferenceService(behaviors, orders, embeddings, properties);

    @Test
    void purchaseContributionMultipliesConfiguredWeightByQuantityAtSameTimestamp() {
        LocalDateTime cutoff = LocalDateTime.of(2026, 1, 2, 0, 0);
        Product viewed = product(1L);
        Product purchased = product(2L);
        when(behaviors.findBefore(eq(7L), any(), eq(cutoff), any())).thenReturn(List.of(view(viewed, cutoff.minusDays(1))));
        when(orders.completedPurchaseEventsBefore(7L, cutoff))
                .thenReturn(List.<Object[]>of(new Object[]{purchased, cutoff.minusDays(1), 2}));
        when(embeddings.loadValid(anyCollection())).thenReturn(Map.of(1L, new double[]{1, 0}, 2L, new double[]{0, 1}));

        assertThat(service.weighted(7L, cutoff).orElseThrow())
                .containsExactly(1.0 / 7.0, 6.0 / 7.0);
    }

    @Test
    void newerViewOutweighsOlderViewAndMissingOrZeroVectorsAreSafe() {
        LocalDateTime cutoff = LocalDateTime.of(2026, 2, 1, 0, 0);
        Product old = product(1L);
        Product recent = product(2L);
        when(behaviors.findBefore(eq(8L), any(), eq(cutoff), any())).thenReturn(List.of(
                view(old, cutoff.minusDays(30)), view(recent, cutoff.minusDays(1))));
        when(orders.completedPurchaseEventsBefore(8L, cutoff)).thenReturn(List.of());
        when(embeddings.loadValid(anyCollection())).thenReturn(Map.of(1L, new double[]{1, 0}, 2L, new double[]{0, 1}));
        double[] vector = service.weighted(8L, cutoff).orElseThrow();
        assertThat(vector[1]).isGreaterThan(vector[0]);

        when(embeddings.loadValid(anyCollection())).thenReturn(Map.of(1L, new double[]{0, 0}));
        assertThat(service.weighted(8L, cutoff)).isEmpty();
    }

    @Test
    void temporalProfileUsesOnlyCompletionTimeQueriesWithoutChangingRuntimeProfile() {
        LocalDateTime cutoff = LocalDateTime.of(2026, 7, 1, 12, 0);
        Product prior = product(1L);
        Product futureCompletion = product(2L);
        when(orders.temporalCompletedPurchaseEventsBefore(7L, cutoff))
                .thenReturn(List.<Object[]>of(new Object[]{prior, cutoff.minusDays(1), 1}));
        when(orders.completedPurchaseEventsBefore(7L, cutoff))
                .thenReturn(List.<Object[]>of(new Object[]{futureCompletion, cutoff.minusDays(2), 1}));
        when(embeddings.loadValid(anyCollection()))
                .thenReturn(Map.of(1L, new double[]{1, 0}, 2L, new double[]{0, 1}));

        assertThat(service.weightedTemporal(7L, cutoff).orElseThrow()).containsExactly(1.0, 0.0);
        assertThat(service.purchasedProductIdsTemporal(7L, cutoff)).containsExactly(1L);
        verify(orders, never()).completedPurchaseEventsBefore(7L, cutoff);

        assertThat(service.weighted(7L, cutoff).orElseThrow()).containsExactly(0.0, 1.0);
        verify(orders).completedPurchaseEventsBefore(7L, cutoff);
    }

    private Product product(Long id) {
        Product product = new Product();
        product.setId(id);
        return product;
    }

    private UserBehaviorLog view(Product product, LocalDateTime timestamp) {
        UserBehaviorLog log = new UserBehaviorLog();
        log.setProduct(product);
        log.setCreatedAt(timestamp);
        log.setActionType(UserBehaviorLog.ActionType.VIEW);
        return log;
    }
}
