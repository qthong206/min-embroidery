package com.minembroidery.shop.recommendation;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.service.*;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RecommendationTemporalEvaluationTests {
    @Test
    void noPriorHistoryIsExcludedInsteadOfCountedAsModelMiss() {
        Harness harness = new Harness();
        harness.groundTruth(9L, harness.first, harness.t1);

        var report = harness.evaluate();

        assertThat(report.totalGroundTruthCandidates()).isEqualTo(1);
        assertThat(report.eligiblePersonalizedSamples()).isZero();
        assertThat(report.coldStartSamples()).isEqualTo(1);
        assertThat(report.configurations()).allSatisfy(result -> {
            assertThat(result.samples()).isZero();
            assertThat(result.hitRateAtK()).isNull();
            assertThat(result.ndcgAtK()).isNull();
            assertThat(result.coverage()).isNull();
        });
        verifyNoInteractions(harness.baseline, harness.ranking, harness.popularity);
    }

    @Test
    void priorViewProfileMakesSampleEligible() {
        Harness harness = new Harness();
        harness.groundTruth(9L, harness.first, harness.t1);
        harness.usableProfile(9L, harness.t1, harness.first, Set.of());

        var report = harness.evaluate();

        assertThat(report.eligiblePersonalizedSamples()).isEqualTo(1);
        assertThat(report.coldStartSamples()).isZero();
        assertThat(report.purchaseSamples()).isEqualTo(1);
        assertThat(report.viewSamples()).isZero();
        assertThat(report.configurations()).allSatisfy(result -> {
            assertThat(result.samples()).isEqualTo(1);
            assertThat(result.hitRateAtK()).isEqualTo(1.0);
        });
    }

    @Test
    void priorPurchaseProfileMakesSampleEligible() {
        Harness harness = new Harness();
        harness.groundTruth(9L, harness.first, harness.t1);
        harness.usableProfile(9L, harness.t1, harness.first, Set.of(99L));

        var report = harness.evaluate();

        assertThat(report.eligiblePersonalizedSamples()).isEqualTo(1);
        verify(harness.preferences).purchasedProductIdsTemporal(9L, harness.t1);
        assertThat(report.configurations()).allMatch(result -> result.samples() == 1);
    }

    @Test
    void futureInteractionDoesNotMakeEarlierGroundTruthEligible() {
        Harness harness = new Harness();
        LocalDateTime futureCutoff = harness.t1.plusDays(1);
        harness.groundTruth(9L, harness.first, harness.t1);
        when(harness.preferences.simpleAverageTemporal(9L, futureCutoff)).thenReturn(Optional.of(new double[]{1}));
        when(harness.preferences.weightedTemporal(9L, futureCutoff)).thenReturn(Optional.of(new double[]{1}));

        var report = harness.evaluate();

        assertThat(report.eligiblePersonalizedSamples()).isZero();
        assertThat(report.coldStartSamples()).isEqualTo(1);
        verify(harness.preferences).simpleAverageTemporal(9L, harness.t1);
        verify(harness.preferences).weightedTemporal(9L, harness.t1);
        verify(harness.preferences, never()).simpleAverageTemporal(9L, futureCutoff);
        verify(harness.preferences, never()).weightedTemporal(9L, futureCutoff);
    }

    @Test
    void allModelsUseExactlyTheSameEligiblePersonalizedSampleSet() {
        Harness harness = new Harness();
        when(harness.orders.allCompletedPurchaseEventsForTemporalEvaluation()).thenReturn(List.of(
                new Object[]{9L, harness.first.getId(), harness.t1},
                new Object[]{10L, harness.second.getId(), harness.t2}));
        harness.usableProfile(9L, harness.t1, harness.first, Set.of());

        var report = harness.evaluate();

        assertThat(report.totalGroundTruthCandidates()).isEqualTo(2);
        assertThat(report.eligiblePersonalizedSamples()).isEqualTo(1);
        assertThat(report.coldStartSamples()).isEqualTo(1);
        assertThat(report.configurations()).extracting(RecommendationEvaluationService.ConfigurationResult::samples)
                .containsExactly(1, 1, 1);
        verify(harness.baseline, times(1)).rankTemporal(anyLong(), isNull(), anyList(), any(), eq(5));
        verify(harness.baseline, never()).rankTemporal(eq(10L), isNull(), anyList(), eq(harness.t2), eq(5));
        verify(harness.ranking, times(1)).rankEmbeddingOnly(any(), anyList(), anyMap(), eq(5));
        verify(harness.ranking, times(1)).rankForUser(any(), anyList(), anyMap(), anyMap(), anySet(), eq(5));
    }

    @Test
    void zeroEligibleSamplesProducesExplicitInsufficientStatusAndNullMetrics() {
        Harness harness = new Harness();
        harness.groundTruth(9L, harness.first, harness.t1);

        var report = harness.evaluate();

        assertThat(report.evaluationStatus()).isEqualTo("INSUFFICIENT PERSONALIZED EVALUATION DATA");
        assertThat(report.configurations()).allSatisfy(result -> {
            assertThat(result.hitRateAtK()).isNull();
            assertThat(result.ndcgAtK()).isNull();
            assertThat(result.coverage()).isNull();
        });
    }

    @Test
    void legacyCompletedOrderWithoutCompletionTimeIsExcludedAndCountedSeparately() {
        Harness harness = new Harness();
        when(harness.orders.allCompletedPurchaseEventsForTemporalEvaluation())
                .thenReturn(List.<Object[]>of(new Object[]{9L, harness.first.getId(), null}));

        var report = harness.evaluate();

        assertThat(report.totalGroundTruthCandidates()).isEqualTo(1);
        assertThat(report.unknownCompletionSamples()).isEqualTo(1);
        assertThat(report.coldStartSamples()).isZero();
        assertThat(report.eligiblePersonalizedSamples()).isZero();
        assertThat(report.configurations()).allSatisfy(result -> assertThat(result.hitRateAtK()).isNull());
        verifyNoInteractions(harness.preferences, harness.baseline, harness.popularity, harness.ranking);
    }

    private static final class Harness {
        private final LocalDateTime t1 = LocalDateTime.of(2026, 4, 4, 12, 0);
        private final LocalDateTime t2 = t1.plusDays(1);
        private final Product first = product(4L);
        private final Product second = product(5L);
        private final OrderItemRepository orders = mock(OrderItemRepository.class);
        private final RecommendationCandidateService candidates = mock(RecommendationCandidateService.class);
        private final RuleBasedRecommendationBaseline baseline = mock(RuleBasedRecommendationBaseline.class);
        private final UserPreferenceService preferences = mock(UserPreferenceService.class);
        private final ProductEmbeddingService embeddings = mock(ProductEmbeddingService.class);
        private final PopularityService popularity = mock(PopularityService.class);
        private final RecommendationRankingService ranking = mock(RecommendationRankingService.class);
        private final RecommendationEvaluationService service;

        private Harness() {
            RecommendationProperties properties = new RecommendationProperties(
                    "gemini", "gemini-embedding-001", "v1", 1, 3, 30, 0.85, 0.15, 0.90);
            when(candidates.eligible(null)).thenReturn(List.of(first, second));
            when(embeddings.loadValid(anyCollection())).thenReturn(Map.of(
                    first.getId(), new double[]{1}, second.getId(), new double[]{0.5}));
            service = new RecommendationEvaluationService(orders, candidates, baseline, preferences,
                    embeddings, popularity, ranking, properties);
        }

        private void groundTruth(Long userId, Product target, LocalDateTime cutoff) {
            when(orders.allCompletedPurchaseEventsForTemporalEvaluation())
                    .thenReturn(List.<Object[]>of(new Object[]{userId, target.getId(), cutoff}));
        }

        private void usableProfile(Long userId, LocalDateTime cutoff, Product target, Set<Long> purchased) {
            when(preferences.simpleAverageTemporal(userId, cutoff)).thenReturn(Optional.of(new double[]{1}));
            when(preferences.weightedTemporal(userId, cutoff)).thenReturn(Optional.of(new double[]{1}));
            when(preferences.purchasedProductIdsTemporal(userId, cutoff)).thenReturn(purchased);
            when(baseline.rankTemporal(eq(userId), isNull(), anyList(), eq(cutoff), eq(5))).thenReturn(List.of(target));
            when(ranking.rankEmbeddingOnly(any(), anyList(), anyMap(), eq(5))).thenReturn(List.of(target));
            when(popularity.normalizedTemporal(anyList(), eq(cutoff))).thenReturn(Map.of());
            when(ranking.rankForUser(any(), anyList(), anyMap(), anyMap(), anySet(), eq(5)))
                    .thenReturn(List.of(target));
        }

        private RecommendationEvaluationService.EvaluationReport evaluate() {
            return service.evaluate(5);
        }

        private static Product product(Long id) {
            Product product = new Product();
            product.setId(id);
            return product;
        }
    }
}
