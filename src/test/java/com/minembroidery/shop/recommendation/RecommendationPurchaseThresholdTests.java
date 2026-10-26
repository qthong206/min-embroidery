package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import com.minembroidery.shop.repository.UserRepository;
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

class RecommendationPurchaseThresholdTests {
    private final ProductRepository products = mock(ProductRepository.class);
    private final UserBehaviorLogRepository behaviors = mock(UserBehaviorLogRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final ProductService productService = mock(ProductService.class);
    private final RecommendationCandidateService candidates = mock(RecommendationCandidateService.class);
    private final ProductEmbeddingService embeddings = mock(ProductEmbeddingService.class);
    private final UserPreferenceService preferences = mock(UserPreferenceService.class);
    private final PopularityService popularity = mock(PopularityService.class);
    private final RuleBasedRecommendationBaseline baseline = mock(RuleBasedRecommendationBaseline.class);
    private final PurchaseHistoryProfileService profiles = mock(PurchaseHistoryProfileService.class);
    private final RecommendationProperties properties = new RecommendationProperties(
            "gemini", "gemini-embedding-001", "v1", 1, 3, 30, 0.85, 0.15, 0.90);
    private final RecommendationRankingService ranking = new RecommendationRankingService(properties);
    private final RecommendationService service = new RecommendationService(products, behaviors, users,
            productService, candidates, embeddings, preferences, popularity, ranking, baseline, profiles, properties);

    @Test
    void belowNinetyPercentIsRejectedAndExactlyNinetyPercentPasses() {
        Product rejected = product(1);
        Product passed = product(2);
        personalized(List.of(rejected, passed), Map.of(1L, vectorForPercent(89), 2L, vectorForPercent(90)));

        assertThat(ids(service.recommend(7L, null, 5))).containsExactly(2L);
    }

    @Test
    void highPopularityCannotBringBelowThresholdCandidateBack() {
        Product popularButUnrelated = product(1);
        Product related = product(2);
        personalized(List.of(popularButUnrelated, related),
                Map.of(1L, vectorForPercent(89.99), 2L, vectorForPercent(91)));
        when(popularity.normalized(anyList(), any())).thenReturn(Map.of(1L, 1.0, 2L, 0.0));

        assertThat(ids(service.recommend(7L, null, 5))).containsExactly(2L);
    }

    @Test
    void fewerThanFivePassingCandidatesAreNotPaddedAndMissingVectorIsRejected() {
        Product first = product(1);
        Product second = product(2);
        Product missing = product(3);
        personalized(List.of(first, second, missing), Map.of(1L, vectorForPercent(90), 2L, vectorForPercent(95)));

        assertThat(ids(service.recommend(7L, null, 5))).containsExactly(2L, 1L);
    }

    @Test
    void validPurchaseProfileWithNoPassingCandidateReturnsEmptyNotPopularFallback() {
        Product unrelated = product(1);
        personalized(List.of(unrelated), Map.of(1L, vectorForPercent(89)));

        assertThat(service.recommend(7L, null, 5)).isEmpty();
        verify(popularity, never()).rankPopular(anyList(), any(), anyInt());
    }

    @Test
    void guestNewUserAndViewOnlyUserUsePopularFallback() {
        Product popular = product(1);
        when(candidates.eligible(null)).thenReturn(List.of(popular));
        when(profiles.build(nullable(Long.class), any())).thenReturn(noHistory());
        when(popularity.rankPopular(anyList(), any(), eq(5))).thenReturn(List.of(popular));
        response(popular);

        assertThat(ids(service.recommend(null, null, 5))).containsExactly(1L);
        assertThat(ids(service.recommend(8L, null, 5))).containsExactly(1L);
        assertThat(ids(service.recommend(9L, null, 5))).containsExactly(1L);
        verifyNoInteractions(preferences);
        verify(popularity, times(3)).rankPopular(anyList(), any(), eq(5));
    }

    @Test
    void completedPurchasesWithoutUsableEmbeddingUsePopularFallback() {
        Product popular = product(1);
        when(candidates.eligible(null)).thenReturn(List.of(popular));
        when(profiles.build(eq(7L), any())).thenReturn(new PurchaseHistoryProfileService.Profile(
                PurchaseHistoryProfileService.Status.NO_USABLE_PURCHASE_EMBEDDING, null,
                List.of(), 1, 0, 0));
        when(popularity.rankPopular(anyList(), any(), eq(5))).thenReturn(List.of(popular));
        response(popular);

        assertThat(ids(service.recommend(7L, null, 5))).containsExactly(1L);
        verifyNoInteractions(preferences);
    }

    @Test
    void productDetailStillUsesItemRankingAndDoesNotReadPurchaseProfile() {
        Product current = product(1);
        Product similar = product(2);
        when(products.findByIdWithCategory(1L)).thenReturn(Optional.of(current));
        when(candidates.eligible(1L)).thenReturn(List.of(similar));
        when(embeddings.loadValid(current)).thenReturn(Optional.of(new double[]{1, 0}));
        when(embeddings.loadValid(anyCollection())).thenReturn(Map.of(2L, new double[]{1, 0}));
        when(popularity.normalized(anyList(), any())).thenReturn(Map.of());
        response(similar);

        assertThat(ids(service.recommend(7L, 1L, 5))).containsExactly(2L);
        verifyNoInteractions(profiles);
    }

    private void personalized(List<Product> list, Map<Long, double[]> vectors) {
        when(candidates.eligible(null)).thenReturn(list);
        when(profiles.build(eq(7L), any())).thenReturn(new PurchaseHistoryProfileService.Profile(
                PurchaseHistoryProfileService.Status.ELIGIBLE, new double[]{1, 0},
                List.of(), 1, 1, 1));
        when(embeddings.loadValid(anyCollection())).thenReturn(vectors);
        when(preferences.weighted(eq(7L), any())).thenReturn(Optional.of(new double[]{1, 0}));
        when(preferences.purchasedProductIds(eq(7L), any())).thenReturn(Set.of());
        when(popularity.normalized(anyList(), any())).thenReturn(Map.of());
        list.forEach(this::response);
    }

    private void response(Product product) {
        ProductResponse response = mock(ProductResponse.class);
        when(response.getId()).thenReturn(product.getId());
        when(productService.toResponse(product)).thenReturn(response);
    }

    private static Product product(long id) {
        Product result = new Product();
        result.setId(id);
        result.setName("Product " + id);
        result.setIsActive(true);
        return result;
    }

    private static PurchaseHistoryProfileService.Profile noHistory() {
        return new PurchaseHistoryProfileService.Profile(PurchaseHistoryProfileService.Status.NO_PURCHASE_HISTORY,
                null, List.of(), 0, 0, 0);
    }

    private static double[] vectorForPercent(double percent) {
        double cosine = percent / 50.0 - 1.0;
        return new double[]{cosine, Math.sqrt(1.0 - cosine * cosine)};
    }

    private static List<Long> ids(List<ProductResponse> products) {
        return products.stream().map(ProductResponse::getId).toList();
    }
}
