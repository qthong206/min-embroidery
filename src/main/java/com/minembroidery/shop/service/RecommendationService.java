package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.UserBehaviorLog;
import com.minembroidery.shop.exception.ProductException;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import com.minembroidery.shop.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class RecommendationService {
    private static final Logger LOG = LoggerFactory.getLogger(RecommendationService.class);
    private static final int MAX_RESULTS = 24;
    private final ProductRepository products;
    private final UserBehaviorLogRepository behaviorLogs;
    private final UserRepository users;
    private final ProductService productService;
    private final RecommendationCandidateService candidates;
    private final ProductEmbeddingService embeddings;
    private final UserPreferenceService preferences;
    private final PopularityService popularity;
    private final RecommendationRankingService ranking;
    private final RuleBasedRecommendationBaseline baseline;
    private final PurchaseHistoryProfileService purchaseProfiles;
    private final RecommendationProperties properties;

    public RecommendationService(ProductRepository products, UserBehaviorLogRepository behaviorLogs,
                                 UserRepository users, ProductService productService,
                                 RecommendationCandidateService candidates, ProductEmbeddingService embeddings,
                                 UserPreferenceService preferences, PopularityService popularity,
                                 RecommendationRankingService ranking, RuleBasedRecommendationBaseline baseline,
                                 PurchaseHistoryProfileService purchaseProfiles, RecommendationProperties properties) {
        this.products = products;
        this.behaviorLogs = behaviorLogs;
        this.users = users;
        this.productService = productService;
        this.candidates = candidates;
        this.embeddings = embeddings;
        this.preferences = preferences;
        this.popularity = popularity;
        this.ranking = ranking;
        this.baseline = baseline;
        this.purchaseProfiles = purchaseProfiles;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> recommend(Long userId, Long currentProductId, int requestedLimit) {
        Product current = currentProductId == null ? null : products.findByIdWithCategory(currentProductId)
                .filter(product -> Boolean.TRUE.equals(product.getIsActive()))
                .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
        int limit = Math.max(1, Math.min(requestedLimit, MAX_RESULTS));
        LocalDateTime now = LocalDateTime.now();
        List<Product> candidateList = candidates.eligible(currentProductId);
        List<Product> ranked;
        if (current != null) {
            var context = embeddings.loadValid(current);
            if (context.isPresent()) {
                var candidateVectors = embeddings.loadValid(candidateList);
                LOG.debug("Recommendation engine=HYBRID_AI context=PRODUCT_DETAIL candidates={} embedded={}",
                        candidateList.size(), candidateVectors.size());
                ranked = ranking.rankSimilarProducts(context.get(), candidateList, candidateVectors,
                        popularity.normalized(candidateList, now), limit);
            } else {
                LOG.debug("Recommendation engine=RULE_BASED_FALLBACK context=PRODUCT_DETAIL reason=missing_current_embedding");
                ranked = baseline.rank(userId, current, candidateList, now, limit);
            }
        } else {
            var purchaseProfile = purchaseProfiles.build(userId, now);
            if (purchaseProfile.status() == PurchaseHistoryProfileService.Status.ELIGIBLE) {
                var candidateVectors = embeddings.loadValid(candidateList);
                double threshold = properties.purchaseMinimumSimilarity();
                List<Product> passed = candidateList.stream()
                        .filter(product -> {
                            double similarity = VectorMath.normalizedCosine(purchaseProfile.vector(),
                                    candidateVectors.get(product.getId()));
                            return Double.isFinite(similarity) && similarity >= threshold;
                        }).toList();
                LOG.debug("Recommendation engine=HYBRID_AI context=HOME candidates={} passed={} threshold={}",
                        candidateList.size(), passed.size(), threshold);
                double[] rankingContext = preferences.weighted(userId, now).orElse(purchaseProfile.vector());
                ranked = ranking.rankForUser(rankingContext, passed, candidateVectors,
                        popularity.normalized(candidateList, now), preferences.purchasedProductIds(userId, now), limit);
            } else {
                LOG.debug("Recommendation engine=POPULAR_FALLBACK context=HOME reason={}", purchaseProfile.status());
                ranked = popularity.rankPopular(candidateList, now, limit);
            }
        }
        return ranked.stream().map(productService::toResponse).toList();
    }

    @Transactional
    public void recordView(Long userId, Long productId) {
        Product product = products.findById(productId)
                .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
        if (!Boolean.TRUE.equals(product.getIsActive())) {
            throw new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm.");
        }
        LocalDateTime now = LocalDateTime.now();
        if (behaviorLogs.existsByUserIdAndProductIdAndActionTypeAndCreatedAtAfter(userId, productId,
                UserBehaviorLog.ActionType.VIEW, now.minusMinutes(10))) return;
        UserBehaviorLog view = new UserBehaviorLog();
        view.setUser(users.getReferenceById(userId));
        view.setProduct(product);
        view.setActionType(UserBehaviorLog.ActionType.VIEW);
        view.setCreatedAt(now);
        behaviorLogs.save(view);
    }
}
