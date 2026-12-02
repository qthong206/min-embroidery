package com.minembroidery.shop.recommendation;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.service.PopularityService;
import com.minembroidery.shop.service.RecommendationCandidateService;
import com.minembroidery.shop.service.RecommendationRankingService;
import com.minembroidery.shop.service.VectorMath;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RecommendationRankingTests {
    @Test
    void cosineHandlesInvalidVectorsAndRankingUsesSeparateContext() {
        assertThat(VectorMath.cosine(new double[]{0, 0}, new double[]{1, 0})).isNaN();
        assertThat(VectorMath.cosine(new double[]{1}, new double[]{1, 0})).isNaN();
        assertThat(VectorMath.cosine(new double[]{Double.NaN}, new double[]{1})).isNaN();

        var ranking = new RecommendationRankingService(new RecommendationProperties(
                "openai", "model", "v1", 1, 3, 30, 0.85, 0.15, 0.90));
        Product a = product(1L, true, 1);
        Product b = product(2L, true, 1);
        Map<Long, double[]> vectors = Map.of(1L, new double[]{1, 0}, 2L, new double[]{0, 1});
        assertThat(ranking.rankForUser(new double[]{0, 1}, List.of(a, b), vectors, Map.of(), Set.of(), 2))
                .extracting(Product::getId).containsExactly(2L, 1L);
        assertThat(ranking.rankSimilarProducts(new double[]{1, 0}, List.of(a, b), vectors, Map.of(), 2))
                .extracting(Product::getId).containsExactly(1L, 2L);
    }

    @Test
    void missingSingleCandidateEmbeddingDoesNotBreakHybridList() {
        var ranking = new RecommendationRankingService(new RecommendationProperties(
                "gemini", "gemini-embedding-001", "v1", 1, 3, 30, 0.85, 0.15, 0.90));
        Product embedded = product(1L, true, 1);
        Product missing = product(2L, true, 1);

        assertThat(ranking.rankForUser(new double[]{1, 0}, List.of(embedded, missing),
                Map.of(embedded.getId(), new double[]{1, 0}), Map.of(missing.getId(), 1.0), Set.of(), 2))
                .extracting(Product::getId).containsExactly(1L, 2L);
        assertThat(ranking.rankEmbeddingOnly(new double[]{1, 0}, List.of(embedded, missing),
                Map.of(embedded.getId(), new double[]{1, 0}), 2))
                .extracting(Product::getId).containsExactly(1L);
    }

    @Test
    void candidatesAndPopularityRespectBusinessRulesAndRanges() {
        ProductRepository products = mock(ProductRepository.class);
        Product active = product(1L, true, 2);
        Product current = product(2L, true, 2);
        when(products.findRecommendable()).thenReturn(List.of(active, current));
        assertThat(new RecommendationCandidateService(products).eligible(2L))
                .extracting(Product::getId).containsExactly(1L);

        OrderItemRepository orders = mock(OrderItemRepository.class);
        LocalDateTime cutoff = LocalDateTime.now();
        when(orders.completedPurchaseCountsBefore(cutoff)).thenReturn(List.<Object[]>of(new Object[]{1L, 10L}));
        Map<Long, Double> popularity = new PopularityService(orders).normalized(List.of(active, current), cutoff);
        assertThat(popularity.get(1L)).isEqualTo(1.0);
        assertThat(popularity.get(2L)).isZero();
        assertThat(popularity.values()).allMatch(value -> value >= 0 && value <= 1);
    }

    private Product product(Long id, boolean active, int stock) {
        Product product = new Product();
        product.setId(id);
        product.setIsActive(active);
        product.setStock(stock);
        return product;
    }
}
