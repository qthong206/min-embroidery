package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class RecommendationRankingService {
    private final RecommendationProperties properties;

    public RecommendationRankingService(RecommendationProperties properties) {
        this.properties = properties;
    }

    public List<Product> rankForUser(double[] userVector, List<Product> candidates,
                                     Map<Long, double[]> candidateVectors, Map<Long, Double> popularity,
                                     Set<Long> purchased, int limit) {
        return rank(userVector, candidates, candidateVectors, popularity, purchased, limit, true);
    }

    public List<Product> rankSimilarProducts(double[] currentVector, List<Product> candidates,
                                              Map<Long, double[]> candidateVectors,
                                              Map<Long, Double> popularity, int limit) {
        return rank(currentVector, candidates, candidateVectors, popularity, Set.of(), limit, false);
    }

    public List<Product> rankEmbeddingOnly(double[] context, List<Product> candidates,
                                           Map<Long, double[]> candidateVectors, int limit) {
        return candidates.stream()
                .map(product -> new Scored(product, semantic(context, candidateVectors.get(product.getId()))))
                .filter(scored -> Double.isFinite(scored.score()))
                .sorted(order()).limit(limit).map(Scored::product).toList();
    }

    private List<Product> rank(double[] context, List<Product> candidates, Map<Long, double[]> vectors,
                               Map<Long, Double> popularity, Set<Long> purchased, int limit,
                               boolean suppressPurchased) {
        return candidates.stream().map(product -> {
                    double semantic = semantic(context, vectors.get(product.getId()));
                    double score = properties.beta() * popularity.getOrDefault(product.getId(), 0.0);
                    if (Double.isFinite(semantic)) score += properties.alpha() * semantic;
                    if (suppressPurchased && purchased.contains(product.getId())) score -= 0.05;
                    return new Scored(product, score);
                }).sorted(order()).limit(limit).map(Scored::product).toList();
    }

    private double semantic(double[] context, double[] candidate) {
        return VectorMath.normalizedCosine(context, candidate);
    }

    private Comparator<Scored> order() {
        return Comparator.comparingDouble(Scored::score).reversed()
                .thenComparing(scored -> scored.product().getId(), Comparator.reverseOrder());
    }

    private record Scored(Product product, double score) {}
}
