package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.ProductEmbedding;
import com.minembroidery.shop.repository.ProductEmbeddingRepository;
import com.minembroidery.shop.repository.ProductRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class ProductEmbeddingService {
    private final ProductRepository products;
    private final ProductEmbeddingRepository embeddings;
    private final EmbeddingProvider provider;
    private final RecommendationProperties properties;
    private final ObjectMapper mapper;
    private final TransactionTemplate transactions;

    public ProductEmbeddingService(ProductRepository products, ProductEmbeddingRepository embeddings,
                                   EmbeddingProvider provider, RecommendationProperties properties,
                                   ObjectMapper mapper, PlatformTransactionManager transactionManager) {
        this.products = products;
        this.embeddings = embeddings;
        this.provider = provider;
        this.properties = properties;
        this.mapper = mapper;
        this.transactions = new TransactionTemplate(transactionManager);
        this.transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public String canonicalContent(Product product) {
        return "name: " + normalize(product.getName()) + "\n"
                + "category: " + normalize(product.getCategory() == null ? null : product.getCategory().getName()) + "\n"
                + "description: " + normalize(product.getDescription());
    }

    public String contentHash(Product product) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(canonicalContent(product).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }

    private String normalize(String value) {
        if (value == null) return "";
        return Normalizer.normalize(value, Normalizer.Form.NFC).strip().replaceAll("\\s+", " ");
    }

    public Optional<double[]> loadValid(Product product) {
        return loadValid(List.of(product)).values().stream().findFirst();
    }

    public Map<Long, double[]> loadValid(Collection<Product> productList) {
        if (productList == null || productList.isEmpty()) return Map.of();
        Map<Long, Product> byId = new LinkedHashMap<>();
        for (Product product : productList) if (product != null && product.getId() != null) byId.put(product.getId(), product);
        Map<Long, double[]> result = new LinkedHashMap<>();
        for (ProductEmbedding stored : embeddings.findByProductIdIn(byId.keySet())) {
            Product current = byId.get(stored.getProduct().getId());
            if (current == null || !isMetadataValid(stored, contentHash(current))) continue;
            double[] vector = parse(stored.getEmbedding());
            if (VectorMath.isValid(vector) && stored.getEmbeddingDimension() == vector.length) {
                result.put(current.getId(), vector);
            }
        }
        return result;
    }

    /** Generates only when missing/stale. The provider call happens outside the database transaction. */
    public GenerationResult ensureEmbedding(Long productId) {
        Snapshot snapshot = products.findByIdWithCategory(productId)
                .map(p -> new Snapshot(p.getId(), canonicalContent(p), contentHash(p)))
                .orElse(null);
        if (snapshot == null) return GenerationResult.NOT_FOUND;
        ProductEmbedding existing = embeddings.findByProductId(productId).orElse(null);
        if (existing != null && isStoredVectorValid(existing, snapshot.hash())) return GenerationResult.ALREADY_VALID;

        double[] generated = provider.embed(snapshot.content());
        if (!VectorMath.isValid(generated)) throw new EmbeddingProviderException("Embedding provider returned an invalid vector");
        return transactions.execute(status -> persistIfCurrent(snapshot, generated));
    }

    private GenerationResult persistIfCurrent(Snapshot requested, double[] vector) {
        Product current = products.findByIdWithLock(requested.productId()).orElse(null);
        if (current == null) return GenerationResult.NOT_FOUND;
        String currentHash = contentHash(current);
        if (!requested.hash().equals(currentHash)) return GenerationResult.STALE_RESPONSE_DISCARDED;

        ProductEmbedding stored = embeddings.findByProductId(requested.productId()).orElseGet(ProductEmbedding::new);
        stored.setProduct(current);
        stored.setEmbedding(write(vector));
        stored.setModelName(properties.model());
        stored.setEmbeddingVersion(properties.version());
        stored.setContentHash(currentHash);
        stored.setEmbeddingDimension(vector.length);
        stored.setUpdatedAt(LocalDateTime.now());
        embeddings.save(stored);
        return GenerationResult.GENERATED;
    }

    public BackfillResult backfill() {
        int generated = 0, alreadyValid = 0, failed = 0, stale = 0;
        List<Product> eligibleProducts = products.findRecommendable();
        for (Product product : eligibleProducts) {
            try {
                GenerationResult result = ensureEmbedding(product.getId());
                if (result == GenerationResult.GENERATED) generated++;
                else if (result == GenerationResult.ALREADY_VALID) alreadyValid++;
                else if (result == GenerationResult.STALE_RESPONSE_DISCARDED) stale++;
            } catch (RuntimeException ex) {
                failed++;
            }
        }
        return new BackfillResult(eligibleProducts.size(), generated, alreadyValid, stale, failed);
    }

    private boolean isStoredVectorValid(ProductEmbedding stored, String hash) {
        if (!isMetadataValid(stored, hash)) return false;
        double[] vector = parse(stored.getEmbedding());
        return VectorMath.isValid(vector) && stored.getEmbeddingDimension() == vector.length;
    }

    private boolean isMetadataValid(ProductEmbedding stored, String hash) {
        return hash.equals(stored.getContentHash())
                && properties.model().equals(stored.getModelName())
                && properties.version().equals(stored.getEmbeddingVersion())
                && stored.getEmbeddingDimension() != null && stored.getEmbeddingDimension() > 0;
    }

    private double[] parse(String json) {
        try {
            return mapper.readValue(json, double[].class);
        } catch (Exception ex) {
            return null;
        }
    }

    private String write(double[] vector) {
        try {
            return mapper.writeValueAsString(vector);
        } catch (Exception ex) {
            throw new IllegalStateException("Could not serialize embedding", ex);
        }
    }

    private record Snapshot(Long productId, String content, String hash) {}
    public record BackfillResult(long totalProducts, int generated, int alreadyValid, int staleResponses, int failed) {}
    public enum GenerationResult { GENERATED, ALREADY_VALID, STALE_RESPONSE_DISCARDED, NOT_FOUND }
}
