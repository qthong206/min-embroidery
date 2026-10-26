package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class RecommendationEvaluationService {
    private final OrderItemRepository orderItems;
    private final RecommendationCandidateService candidates;
    private final RuleBasedRecommendationBaseline baseline;
    private final UserPreferenceService preferences;
    private final ProductEmbeddingService embeddings;
    private final PopularityService popularity;
    private final RecommendationRankingService ranking;
    private final RecommendationProperties properties;

    public RecommendationEvaluationService(OrderItemRepository orderItems,
            RecommendationCandidateService candidates, RuleBasedRecommendationBaseline baseline,
            UserPreferenceService preferences, ProductEmbeddingService embeddings,
            PopularityService popularity, RecommendationRankingService ranking,
            RecommendationProperties properties) {
        this.orderItems = orderItems;
        this.candidates = candidates;
        this.baseline = baseline;
        this.preferences = preferences;
        this.embeddings = embeddings;
        this.popularity = popularity;
        this.ranking = ranking;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public EvaluationReport evaluate(int requestedK) {
        int k = Math.max(1, Math.min(requestedK, 100));
        List<Product> catalog = candidates.eligible(null);
        Set<Long> eligibleIds = catalog.stream().map(Product::getId).collect(java.util.stream.Collectors.toSet());
        Map<Long, double[]> catalogEmbeddings = embeddings.loadValid(catalog);
        Map<String, Accumulator> accumulators = new LinkedHashMap<>();
        accumulators.put("BASELINE", new Accumulator());
        accumulators.put("EMBEDDING_ONLY", new Accumulator());
        accumulators.put("HYBRID_AI", new Accumulator());
        Set<Long> users = new LinkedHashSet<>();
        int totalGroundTruthCandidates = 0;
        int eligiblePersonalizedSamples = 0;
        int coldStartSamples = 0;
        int unknownCompletionSamples = 0;

        for (Object[] row : orderItems.allCompletedPurchaseEventsForTemporalEvaluation()) {
            Long userId = (Long) row[0];
            Long targetId = (Long) row[1];
            LocalDateTime cutoff = (LocalDateTime) row[2];
            if (userId == null || !eligibleIds.contains(targetId)) continue;
            totalGroundTruthCandidates++;
            if (cutoff == null) {
                unknownCompletionSamples++;
                continue;
            }

            var simple = preferences.simpleAverageTemporal(userId, cutoff);
            var weighted = preferences.weightedTemporal(userId, cutoff);
            if (simple.isEmpty() || weighted.isEmpty()) {
                coldStartSamples++;
                continue;
            }

            users.add(userId);
            eligiblePersonalizedSamples++;
            evaluateOne(accumulators.get("BASELINE"), targetId,
                    baseline.rankTemporal(userId, null, catalog, cutoff, k));
            evaluateOne(accumulators.get("EMBEDDING_ONLY"), targetId,
                    ranking.rankEmbeddingOnly(simple.get(), catalog, catalogEmbeddings, k));
            evaluateOne(accumulators.get("HYBRID_AI"), targetId,
                    ranking.rankForUser(weighted.get(), catalog, catalogEmbeddings,
                            popularity.normalizedTemporal(catalog, cutoff),
                            preferences.purchasedProductIdsTemporal(userId, cutoff), k));
        }

        List<ConfigurationResult> configurations = accumulators.entrySet().stream()
                .map(entry -> entry.getValue().result(entry.getKey(), catalog.size())).toList();
        String status = eligiblePersonalizedSamples == 0
                ? "INSUFFICIENT PERSONALIZED EVALUATION DATA"
                : "PERSONALIZED MODEL COMPARISON";
        return new EvaluationReport("personalized exploratory evaluation", "PURCHASE", status, k,
                totalGroundTruthCandidates, eligiblePersonalizedSamples, coldStartSamples, unknownCompletionSamples,
                totalGroundTruthCandidates, 0, users.size(),
                "A sample is eligible only when positive interactions strictly before the ground-truth cutoff "
                        + "produce both simple and weighted preference vectors from valid persisted embeddings.",
                properties.provider(), properties.model(), properties.version(),
                properties.alpha(), properties.beta(), properties.viewWeight(), properties.purchaseWeight(),
                properties.halfLifeDays(), "orders.status=COMPLETED; event time=orders.completed_at; "
                        + "legacy NULL completion timestamps excluded; quantity is purchase count",
                "Current product metadata/embeddings are used because historical metadata snapshots do not exist.",
                configurations);
    }

    private void evaluateOne(Accumulator accumulator, Long targetId, List<Product> result) {
        accumulator.samples++;
        for (Product product : result) accumulator.exposed.add(product.getId());
        for (int i = 0; i < result.size(); i++) {
            Long productId = result.get(i).getId();
            if (targetId.equals(productId)) {
                accumulator.hits++;
                accumulator.ndcg += 1.0 / (Math.log(i + 2) / Math.log(2));
                break;
            }
        }
    }

    public record EvaluationReport(String scope, String groundTruthType, String evaluationStatus, int k,
            int totalGroundTruthCandidates, int eligiblePersonalizedSamples, int coldStartSamples,
            int unknownCompletionSamples,
            int purchaseSamples, int viewSamples, int usersEvaluated, String eligibilityRule,
            String embeddingProvider, String embeddingModel, String embeddingVersion,
            double alpha, double beta, double viewWeight, double purchaseWeight, double halfLifeDays,
            String purchaseSemantics, String limitation, List<ConfigurationResult> configurations) {}

    public record ConfigurationResult(String modelConfig, int samples, Double hitRateAtK,
                                      Double ndcgAtK, Double coverage) {}

    private static final class Accumulator {
        private int samples;
        private int hits;
        private double ndcg;
        private final Set<Long> exposed = new LinkedHashSet<>();

        ConfigurationResult result(String name, int catalogSize) {
            if (samples == 0 || catalogSize == 0) {
                return new ConfigurationResult(name, samples, null, null, null);
            }
            return new ConfigurationResult(name, samples,
                    (double) hits / samples,
                    ndcg / samples,
                    (double) exposed.size() / catalogSize);
        }
    }
}
