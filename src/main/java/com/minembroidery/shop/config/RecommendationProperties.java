package com.minembroidery.shop.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class RecommendationProperties {
    private final String provider;
    private final String model;
    private final String version;
    private final double viewWeight;
    private final double purchaseWeight;
    private final double halfLifeDays;
    private final double alpha;
    private final double beta;
    private final double purchaseMinimumSimilarity;

    public RecommendationProperties(
            @Value("${recommendation.embedding.provider:gemini}") String provider,
            @Value("${recommendation.embedding.model:gemini-embedding-001}") String model,
            @Value("${recommendation.embedding.version:v1}") String version,
            @Value("${recommendation.preference.view-weight:1.0}") double viewWeight,
            @Value("${recommendation.preference.purchase-weight:3.0}") double purchaseWeight,
            @Value("${recommendation.preference.half-life-days:30.0}") double halfLifeDays,
            @Value("${recommendation.ranking.alpha:0.85}") double alpha,
            @Value("${recommendation.ranking.beta:0.15}") double beta,
            @Value("${recommendation.purchase-similarity.minimum:0.90}") double purchaseMinimumSimilarity) {
        this.provider = requireText(provider, "recommendation.embedding.provider");
        this.model = requireText(model, "recommendation.embedding.model");
        this.version = requireText(version, "recommendation.embedding.version");
        if (!Double.isFinite(viewWeight) || viewWeight < 0
                || !Double.isFinite(purchaseWeight) || purchaseWeight < 0
                || viewWeight + purchaseWeight <= 0) {
            throw new IllegalArgumentException("Recommendation preference weights must be finite, non-negative and not both zero");
        }
        if (!Double.isFinite(halfLifeDays) || halfLifeDays <= 0) {
            throw new IllegalArgumentException("recommendation.preference.half-life-days must be positive");
        }
        if (!Double.isFinite(alpha) || alpha < 0 || !Double.isFinite(beta) || beta < 0 || alpha + beta <= 0) {
            throw new IllegalArgumentException("Recommendation ranking weights must be finite, non-negative and not both zero");
        }
        if (!Double.isFinite(purchaseMinimumSimilarity)
                || purchaseMinimumSimilarity < 0 || purchaseMinimumSimilarity > 1) {
            throw new IllegalArgumentException("recommendation.purchase-similarity.minimum must be within [0,1]");
        }
        this.viewWeight = viewWeight;
        this.purchaseWeight = purchaseWeight;
        this.halfLifeDays = halfLifeDays;
        this.alpha = alpha / (alpha + beta);
        this.beta = beta / (alpha + beta);
        this.purchaseMinimumSimilarity = purchaseMinimumSimilarity;
    }

    private String requireText(String value, String property) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException(property + " must not be blank");
        return value.trim();
    }

    public String provider() { return provider; }
    public String model() { return model; }
    public String version() { return version; }
    public double viewWeight() { return viewWeight; }
    public double purchaseWeight() { return purchaseWeight; }
    public double halfLifeDays() { return halfLifeDays; }
    public double alpha() { return alpha; }
    public double beta() { return beta; }
    public double purchaseMinimumSimilarity() { return purchaseMinimumSimilarity; }
}
