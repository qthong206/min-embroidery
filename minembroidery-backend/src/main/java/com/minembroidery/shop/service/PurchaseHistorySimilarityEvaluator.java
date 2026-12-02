package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.ProductRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Current-snapshot semantic evaluation requested for the thesis. It measures how similar the
 * runtime Home recommendations are to a quantity-weighted profile of COMPLETED purchases.
 * This evaluator never changes or reimplements the runtime ranking formula.
 */
@Service
public class PurchaseHistorySimilarityEvaluator {
    private static final int MAX_K = 24;
    private static final String EXPLANATION = "Normalized Semantic Similarity (%) is normalized cosine "
            + "similarity, not purchase probability, confidence, or recommendation accuracy.";

    private final OrderItemRepository orderItems;
    private final ProductRepository products;
    private final ProductEmbeddingService embeddings;
    private final RecommendationService recommendations;
    private final PurchaseHistoryProfileService purchaseProfiles;

    public PurchaseHistorySimilarityEvaluator(OrderItemRepository orderItems, ProductRepository products,
                                              ProductEmbeddingService embeddings,
                                              RecommendationService recommendations,
                                              PurchaseHistoryProfileService purchaseProfiles) {
        this.orderItems = orderItems;
        this.products = products;
        this.embeddings = embeddings;
        this.recommendations = recommendations;
        this.purchaseProfiles = purchaseProfiles;
    }

    /** Evaluates every user found in current COMPLETED purchase history at one explicit snapshot time. */
    @Transactional(readOnly = true)
    public EvaluationReport evaluateCurrent(int requestedK, LocalDateTime evaluationTimestamp) {
        int k = clampK(requestedK);
        Set<Long> userIds = new LinkedHashSet<>();
        for (Object[] row : orderItems.allCompletedPurchaseEvents()) {
            if (row[0] instanceof Long userId) userIds.add(userId);
        }

        List<UserEvaluation> userResults = userIds.stream()
                .map(userId -> evaluateUser(userId, k, evaluationTimestamp))
                .toList();
        List<UserEvaluation> evaluated = userResults.stream()
                .filter(result -> result.averagePurchaseSimilarityPercentAtK() != null)
                .toList();
        int evaluatedPairs = evaluated.stream().mapToInt(UserEvaluation::validRecommendationPairs).sum();
        int skippedItems = userResults.stream().mapToInt(UserEvaluation::skippedRecommendationItems).sum();
        double averageAcrossUsers = evaluated.stream()
                .mapToDouble(UserEvaluation::averagePurchaseSimilarityPercentAtK)
                .average().orElse(Double.NaN);
        int atLeast80 = evaluated.stream().flatMap(result -> result.recommendations().stream())
                .filter(item -> item.normalizedSimilarityPercent() != null)
                .mapToInt(item -> item.normalizedSimilarityPercent() >= 80 ? 1 : 0).sum();
        int from60To80 = evaluated.stream().flatMap(result -> result.recommendations().stream())
                .filter(item -> item.normalizedSimilarityPercent() != null)
                .mapToInt(item -> item.normalizedSimilarityPercent() >= 60
                        && item.normalizedSimilarityPercent() < 80 ? 1 : 0).sum();
        int below60 = evaluatedPairs - atLeast80 - from60To80;

        return new EvaluationReport(
                "CURRENT PURCHASE-HISTORY SEMANTIC EVALUATION",
                evaluated.isEmpty() ? "INSUFFICIENT PURCHASE-HISTORY SEMANTIC DATA"
                        : "EXPLORATORY SEMANTIC EVALUATION",
                evaluationTimestamp,
                k,
                userIds.size(),
                evaluated.size(),
                evaluatedPairs,
                skippedItems,
                Double.isFinite(averageAcrossUsers) ? averageAcrossUsers : null,
                new SimilarityDistribution(atLeast80, from60To80, below60),
                EXPLANATION,
                userResults);
    }

    /** Evaluates one user; ineligible histories are reported as N/A rather than zero similarity. */
    @Transactional(readOnly = true)
    public UserEvaluation evaluateUser(Long userId, int requestedK, LocalDateTime evaluationTimestamp) {
        int k = clampK(requestedK);
        PurchaseHistoryProfileService.Profile profile = purchaseProfiles.build(userId, evaluationTimestamp);
        if (profile.status() != PurchaseHistoryProfileService.Status.ELIGIBLE) {
            return ineligible(userId, k, evaluationTimestamp, profile);
        }

        // Reuse the actual runtime Home engine; evaluation does not create a second ranking formula.
        List<ProductResponse> runtimeTopK = recommendations.recommend(userId, null, k);
        Map<Long, Product> recommendedProducts = byId(products.findAllById(runtimeTopK.stream()
                .map(ProductResponse::getId).filter(java.util.Objects::nonNull).toList()));
        Map<Long, double[]> recommendedVectors = embeddings.loadValid(recommendedProducts.values());

        List<RecommendationSimilarity> similarities = new ArrayList<>();
        double sum = 0;
        Double min = null;
        Double max = null;
        int validPairs = 0;
        int skipped = 0;
        for (ProductResponse recommended : runtimeTopK) {
            double[] candidate = recommendedVectors.get(recommended.getId());
            double rawCosine = VectorMath.cosine(profile.vector(), candidate);
            double normalizedCosine = VectorMath.normalizedCosine(profile.vector(), candidate);
            if (!Double.isFinite(rawCosine) || !Double.isFinite(normalizedCosine)) {
                skipped++;
                similarities.add(new RecommendationSimilarity(recommended.getId(), recommended.getName(),
                        null, null, "NO_USABLE_RECOMMENDED_PRODUCT_EMBEDDING"));
                continue;
            }
            double percent = normalizedCosine * 100.0;
            sum += percent;
            min = min == null ? percent : Math.min(min, percent);
            max = max == null ? percent : Math.max(max, percent);
            validPairs++;
            similarities.add(new RecommendationSimilarity(recommended.getId(), recommended.getName(),
                    rawCosine, percent, "EVALUATED"));
        }

        String status = validPairs == 0 ? UserStatus.NO_USABLE_RECOMMENDATION_EMBEDDING.name()
                : UserStatus.ELIGIBLE.name();
        return new UserEvaluation(userId, evaluationTimestamp, k, status,
                validPairs == 0 ? "No recommended product had a compatible valid persisted embedding." : null,
                profile.history().stream().map(item -> new PurchaseHistoryItem(item.productId(), item.productName(),
                        item.purchasedQuantity(), item.embeddingUsable())).toList(),
                profile.history().size(), profile.totalQuantity(),
                profile.usablePurchaseProducts(), profile.usablePurchaseQuantity(),
                runtimeTopK.stream().map(ProductResponse::getId).toList(), similarities,
                validPairs, skipped, validPairs == 0 ? null : sum / validPairs, min, max, EXPLANATION);
    }

    private UserEvaluation ineligible(Long userId, int k, LocalDateTime timestamp,
                                      PurchaseHistoryProfileService.Profile profile) {
        String reason = profile.status() == PurchaseHistoryProfileService.Status.NO_PURCHASE_HISTORY
                ? "No COMPLETED purchase exists before the evaluation timestamp."
                : "No COMPLETED purchase product had a usable persisted embedding.";
        return new UserEvaluation(userId, timestamp, k, profile.status().name(), reason,
                profile.history().stream().map(item -> new PurchaseHistoryItem(item.productId(), item.productName(),
                        item.purchasedQuantity(), item.embeddingUsable())).toList(),
                profile.history().size(), profile.totalQuantity(),
                profile.usablePurchaseProducts(), profile.usablePurchaseQuantity(),
                List.of(), List.of(), 0, 0, null, null, null, EXPLANATION);
    }

    private int clampK(int requestedK) {
        return Math.max(1, Math.min(requestedK, MAX_K));
    }

    private Map<Long, Product> byId(Collection<Product> productList) {
        Map<Long, Product> result = new LinkedHashMap<>();
        for (Product product : productList) {
            if (product != null && product.getId() != null) result.put(product.getId(), product);
        }
        return result;
    }

    private enum UserStatus {
        ELIGIBLE,
        NO_USABLE_RECOMMENDATION_EMBEDDING
    }

    public record PurchaseHistoryItem(Long productId, String productName, long purchasedQuantity,
                                      boolean embeddingUsable) {}

    public record RecommendationSimilarity(Long productId, String productName, Double rawCosine,
                                           Double normalizedSimilarityPercent, String status) {}

    public record UserEvaluation(Long userId, LocalDateTime evaluationTimestamp, int k, String status,
                                 String reason, List<PurchaseHistoryItem> purchaseHistory,
                                 int distinctPurchasedProducts, long totalPurchasedQuantity,
                                 int usablePurchaseProducts, long usablePurchaseQuantity,
                                 List<Long> recommendedProductIds,
                                 List<RecommendationSimilarity> recommendations,
                                 int validRecommendationPairs, int skippedRecommendationItems,
                                 Double averagePurchaseSimilarityPercentAtK,
                                 Double minPurchaseSimilarityPercentAtK,
                                 Double maxPurchaseSimilarityPercentAtK,
                                 String metricInterpretation) {}

    public record SimilarityDistribution(int atLeast80Percent, int from60ToBelow80Percent,
                                         int below60Percent) {}

    public record EvaluationReport(String protocol, String evaluationStatus,
                                   LocalDateTime evaluationTimestamp, int k,
                                   int candidateUsers, int usersEvaluated,
                                   int recommendationPairsEvaluated, int skippedRecommendationItems,
                                   Double averagePurchaseSimilarityPercentAtKAcrossUsers,
                                   SimilarityDistribution distribution, String metricInterpretation,
                                   List<UserEvaluation> users) {}
}
