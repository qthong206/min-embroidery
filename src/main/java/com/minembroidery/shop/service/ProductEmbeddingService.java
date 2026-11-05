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

    /**
     * Tạo nội dung ổn định từ name, category và description để gửi provider và tính hash.
     */
    public String canonicalContent(Product product) {
        return "name: " + normalize(product.getName()) + "\n"
                + "category: " + normalize(product.getCategory() == null ? null : product.getCategory().getName()) + "\n"
                + "description: " + normalize(product.getDescription());
    }

    /**
     * Tạo SHA-256 của canonical content để nhận biết embedding còn khớp nội dung Product hay không.
     */
    public String contentHash(Product product) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(canonicalContent(product).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }

    /** Chuẩn hóa null, Unicode, khoảng trắng đầu/cuối và khoảng trắng liên tiếp. */
    private String normalize(String value) {
        if (value == null) return "";
        return Normalizer.normalize(value, Normalizer.Form.NFC).strip().replaceAll("\\s+", " ");
    }

    /** Đọc vector hợp lệ của một Product từ database; method này không gọi provider. */
    public Optional<double[]> loadValid(Product product) {
        return loadValid(List.of(product)).values().stream().findFirst();
    }

    /**
     * Đọc hàng loạt vector từ database và chỉ trả các vector đúng hash, model, version và dimension.
     * Key của kết quả là productId, value là vector tương ứng.
     */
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

    /**
     * Đảm bảo Product có embedding hợp lệ: giữ nguyên nếu còn valid, nếu thiếu/stale thì gọi provider.
     * Provider được gọi ngoài transaction ghi database để không giữ lock trong lúc chờ mạng.
     */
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

    /**
     * Chỉ lưu vector nếu content hash hiện tại vẫn giống snapshot đã gửi provider.
     * Check này ngăn response cũ ghi đè embedding của Product vừa được cập nhật lần nữa.
     */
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

    /** Read-only monitoring uses exactly the same validity check as embedding generation. */
    public boolean isValidForCurrentProduct(Product product, ProductEmbedding stored) {
        return stored != null && isStoredVectorValid(stored, contentHash(product));
    }

    /** Kiểm tra toàn bộ Product đang active/còn hàng và chỉ tạo embedding còn thiếu hoặc stale. */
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

    /** Kiểm tra đồng thời metadata, JSON vector, dimension và tính hợp lệ toán học của vector. */
    private boolean isStoredVectorValid(ProductEmbedding stored, String hash) {
        if (!isMetadataValid(stored, hash)) return false;
        double[] vector = parse(stored.getEmbedding());
        return VectorMath.isValid(vector) && stored.getEmbeddingDimension() == vector.length;
    }

    /** Kiểm tra hash, model, version và dimension metadata có khớp config hiện tại không. */
    private boolean isMetadataValid(ProductEmbedding stored, String hash) {
        return hash.equals(stored.getContentHash())
                && properties.model().equals(stored.getModelName())
                && properties.version().equals(stored.getEmbeddingVersion())
                && stored.getEmbeddingDimension() != null && stored.getEmbeddingDimension() > 0;
    }

    /** Chuyển JSON trong product_embeddings thành vector; dữ liệu lỗi được xem là không hợp lệ. */
    private double[] parse(String json) {
        try {
            return mapper.readValue(json, double[].class);
        } catch (Exception ex) {
            return null;
        }
    }

    /** Serialize vector thành JSON text để lưu trong cột embedding. */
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
