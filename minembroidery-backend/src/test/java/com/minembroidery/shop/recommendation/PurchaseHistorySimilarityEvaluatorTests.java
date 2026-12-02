package com.minembroidery.shop.recommendation;

import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.service.ProductEmbeddingService;
import com.minembroidery.shop.service.PurchaseHistoryProfileService;
import com.minembroidery.shop.service.PurchaseHistorySimilarityEvaluator;
import com.minembroidery.shop.service.RecommendationService;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PurchaseHistorySimilarityEvaluatorTests {
    @Test
    void identicalPurchaseAndRecommendationVectorsProduceOneHundredPercentSimilarity() {
        Harness harness = new Harness();
        harness.purchase(harness.first, 1);
        harness.recommend(harness.third);
        harness.vector(harness.first, 1, 0);
        harness.vector(harness.third, 1, 0);

        var result = harness.evaluateUser();

        assertThat(result.recommendations()).singleElement().satisfies(item -> {
            assertThat(item.rawCosine()).isEqualTo(1.0);
            assertThat(item.normalizedSimilarityPercent()).isEqualTo(100.0);
        });
        assertThat(result.averagePurchaseSimilarityPercentAtK()).isEqualTo(100.0);
    }

    @Test
    void multiplePurchasesBuildAQuantityWeightedProfileWithoutTimeDecay() {
        Harness harness = new Harness();
        harness.purchases(List.of(
                new Object[]{harness.first, harness.now.minusDays(30), 1},
                new Object[]{harness.second, harness.now.minusDays(1), 2}));
        harness.recommend(harness.third);
        harness.vector(harness.first, 1, 0);
        harness.vector(harness.second, 0, 1);
        harness.vector(harness.third, 1.0 / 3.0, 2.0 / 3.0);

        var result = harness.evaluateUser();

        assertThat(result.distinctPurchasedProducts()).isEqualTo(2);
        assertThat(result.totalPurchasedQuantity()).isEqualTo(3);
        assertThat(result.usablePurchaseQuantity()).isEqualTo(3);
        assertThat(result.recommendations().getFirst().rawCosine()).isCloseTo(1.0,
                org.assertj.core.data.Offset.offset(1e-12));
    }

    @Test
    void userWithoutCompletedPurchaseReturnsNotApplicableInsteadOfZero() {
        Harness harness = new Harness();

        var result = harness.evaluateUser();

        assertThat(result.status()).isEqualTo("NO_PURCHASE_HISTORY");
        assertThat(result.averagePurchaseSimilarityPercentAtK()).isNull();
        verifyNoInteractions(harness.recommendations);
    }

    @Test
    void purchasesWithoutUsableEmbeddingAreReportedAndNotEvaluated() {
        Harness harness = new Harness();
        harness.purchase(harness.first, 2);

        var result = harness.evaluateUser();

        assertThat(result.status()).isEqualTo("NO_USABLE_PURCHASE_EMBEDDING");
        assertThat(result.averagePurchaseSimilarityPercentAtK()).isNull();
        assertThat(result.purchaseHistory()).singleElement()
                .satisfies(item -> assertThat(item.embeddingUsable()).isFalse());
        verifyNoInteractions(harness.recommendations);
    }

    @Test
    void missingRecommendedEmbeddingIsItemLevelNotApplicableAndExcludedFromAverage() {
        Harness harness = new Harness();
        harness.purchase(harness.first, 1);
        harness.vector(harness.first, 1, 0);
        harness.recommend(harness.third);

        var result = harness.evaluateUser();

        assertThat(result.status()).isEqualTo("NO_USABLE_RECOMMENDATION_EMBEDDING");
        assertThat(result.validRecommendationPairs()).isZero();
        assertThat(result.skippedRecommendationItems()).isEqualTo(1);
        assertThat(result.averagePurchaseSimilarityPercentAtK()).isNull();
        assertThat(result.recommendations().getFirst().normalizedSimilarityPercent()).isNull();
    }

    @Test
    void zeroVectorAndDimensionMismatchDoNotCrashOrEnterAverageDenominator() {
        Harness harness = new Harness();
        harness.purchase(harness.first, 1);
        harness.vector(harness.first, 1, 0);
        harness.recommend(harness.third, harness.fourth);
        harness.vector(harness.third, 0, 0);
        harness.vector(harness.fourth, 1, 0, 0);

        var result = harness.evaluateUser();

        assertThat(result.validRecommendationPairs()).isZero();
        assertThat(result.skippedRecommendationItems()).isEqualTo(2);
        assertThat(result.recommendations()).allSatisfy(item -> {
            assertThat(item.rawCosine()).isNull();
            assertThat(item.normalizedSimilarityPercent()).isNull();
        });
    }

    @Test
    void averageMinimumAndMaximumUseOnlyValidRecommendationPairs() {
        Harness harness = new Harness();
        harness.purchase(harness.first, 1);
        harness.vector(harness.first, 1, 0);
        harness.recommend(harness.third, harness.fourth, harness.fifth);
        harness.vector(harness.third, 1, 0);   // 100%
        harness.vector(harness.fourth, 0, 1);  // 50%
        // fifth intentionally has no embedding and is excluded

        var result = harness.evaluateUser();

        assertThat(result.validRecommendationPairs()).isEqualTo(2);
        assertThat(result.skippedRecommendationItems()).isEqualTo(1);
        assertThat(result.averagePurchaseSimilarityPercentAtK()).isEqualTo(75.0);
        assertThat(result.minPurchaseSimilarityPercentAtK()).isEqualTo(50.0);
        assertThat(result.maxPurchaseSimilarityPercentAtK()).isEqualTo(100.0);
    }

    @Test
    void evaluatorUsesRuntimeHomeTopKAndPreservesItsOrder() {
        Harness harness = new Harness();
        harness.purchase(harness.first, 1);
        harness.vector(harness.first, 1, 0);
        harness.recommend(harness.fourth, harness.third);
        harness.vector(harness.third, 1, 0);
        harness.vector(harness.fourth, 1, 0);

        var result = harness.evaluateUser();

        assertThat(result.recommendedProductIds()).containsExactly(4L, 3L);
        assertThat(result.recommendations()).extracting(
                PurchaseHistorySimilarityEvaluator.RecommendationSimilarity::productId)
                .containsExactly(4L, 3L);
        verify(harness.recommendations).recommend(7L, null, 5);
    }

    @Test
    void aggregateReportCountsUsersPairsAndSimilarityDistribution() {
        Harness harness = new Harness();
        when(harness.orders.allCompletedPurchaseEvents()).thenReturn(List.<Object[]>of(
                new Object[]{7L, 1L, harness.now.minusDays(1)}));
        harness.purchase(harness.first, 1);
        harness.vector(harness.first, 1, 0);
        harness.recommend(harness.third, harness.fourth);
        harness.vector(harness.third, 1, 0);  // 100%, >=80
        harness.vector(harness.fourth, 0, 1); // 50%, <60

        var report = harness.service.evaluateCurrent(5, harness.now);

        assertThat(report.candidateUsers()).isEqualTo(1);
        assertThat(report.usersEvaluated()).isEqualTo(1);
        assertThat(report.evaluationStatus()).isEqualTo("EXPLORATORY SEMANTIC EVALUATION");
        assertThat(report.recommendationPairsEvaluated()).isEqualTo(2);
        assertThat(report.averagePurchaseSimilarityPercentAtKAcrossUsers()).isEqualTo(75.0);
        assertThat(report.distribution().atLeast80Percent()).isEqualTo(1);
        assertThat(report.distribution().below60Percent()).isEqualTo(1);
    }

    private static final class Harness {
        private final LocalDateTime now = LocalDateTime.of(2026, 10, 11, 12, 0);
        private final Product first = product(1L, "First");
        private final Product second = product(2L, "Second");
        private final Product third = product(3L, "Third");
        private final Product fourth = product(4L, "Fourth");
        private final Product fifth = product(5L, "Fifth");
        private final OrderItemRepository orders = mock(OrderItemRepository.class);
        private final ProductRepository products = mock(ProductRepository.class);
        private final ProductEmbeddingService embeddings = mock(ProductEmbeddingService.class);
        private final RecommendationService recommendations = mock(RecommendationService.class);
        private final Map<Long, Product> knownProducts = new LinkedHashMap<>();
        private final Map<Long, double[]> vectors = new LinkedHashMap<>();
        private final PurchaseHistorySimilarityEvaluator service;

        private Harness() {
            for (Product product : List.of(first, second, third, fourth, fifth)) {
                knownProducts.put(product.getId(), product);
            }
            when(products.findAllById(any())).thenAnswer(invocation -> {
                Iterable<Long> ids = invocation.getArgument(0);
                List<Product> result = new ArrayList<>();
                for (Long id : ids) if (knownProducts.containsKey(id)) result.add(knownProducts.get(id));
                return result;
            });
            when(embeddings.loadValid(anyCollection())).thenAnswer(invocation -> {
                Collection<Product> requested = invocation.getArgument(0);
                Map<Long, double[]> result = new LinkedHashMap<>();
                for (Product product : requested) {
                    if (vectors.containsKey(product.getId())) result.put(product.getId(), vectors.get(product.getId()));
                }
                return result;
            });
            service = new PurchaseHistorySimilarityEvaluator(orders, products, embeddings, recommendations,
                    new PurchaseHistoryProfileService(orders, embeddings));
        }

        private void purchase(Product product, int quantity) {
            purchases(List.<Object[]>of(new Object[]{product, now.minusDays(1), quantity}));
        }

        private void purchases(List<Object[]> rows) {
            when(orders.completedPurchaseEventsBefore(7L, now)).thenReturn(rows);
        }

        private void recommend(Product... recommended) {
            List<ProductResponse> responses = java.util.Arrays.stream(recommended)
                    .map(Harness::response).toList();
            when(recommendations.recommend(7L, null, 5)).thenReturn(responses);
        }

        private void vector(Product product, double... vector) {
            vectors.put(product.getId(), vector);
        }

        private PurchaseHistorySimilarityEvaluator.UserEvaluation evaluateUser() {
            return service.evaluateUser(7L, 5, now);
        }

        private static Product product(Long id, String name) {
            Product product = new Product();
            product.setId(id);
            product.setName(name);
            return product;
        }

        private static ProductResponse response(Product product) {
            ProductResponse response = mock(ProductResponse.class);
            when(response.getId()).thenReturn(product.getId());
            when(response.getName()).thenReturn(product.getName());
            return response;
        }
    }
}
