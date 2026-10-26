package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.OrderItemRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Quantity-weighted COMPLETED-purchase profile shared by runtime filtering and snapshot evaluation. */
@Service
public class PurchaseHistoryProfileService {
    private final OrderItemRepository orderItems;
    private final ProductEmbeddingService embeddings;

    public PurchaseHistoryProfileService(OrderItemRepository orderItems, ProductEmbeddingService embeddings) {
        this.orderItems = orderItems;
        this.embeddings = embeddings;
    }

    public Profile build(Long userId, LocalDateTime cutoffExclusive) {
        if (userId == null) return Profile.noHistory();
        List<Object[]> rows = orderItems.completedPurchaseEventsBefore(userId, cutoffExclusive);
        if (rows.isEmpty()) return Profile.noHistory();

        Map<Long, Purchase> purchases = new LinkedHashMap<>();
        long totalQuantity = 0;
        for (Object[] row : rows) {
            if (!(row[0] instanceof Product product) || product.getId() == null
                    || !(row[2] instanceof Number quantityValue)) continue;
            long quantity = quantityValue.longValue();
            if (quantity <= 0) continue;
            purchases.computeIfAbsent(product.getId(), ignored -> new Purchase(product)).quantity += quantity;
            totalQuantity += quantity;
        }
        if (purchases.isEmpty()) return Profile.noHistory();

        Map<Long, double[]> vectors = embeddings.loadValid(purchases.values().stream()
                .map(Purchase::product).toList());
        double[] sum = null;
        long usableQuantity = 0;
        Set<Long> usableIds = new LinkedHashSet<>();
        for (Purchase purchase : purchases.values()) {
            double[] vector = vectors.get(purchase.product().getId());
            if (!VectorMath.isValid(vector)) continue;
            if (sum == null) sum = new double[vector.length];
            if (sum.length != vector.length) continue;
            for (int i = 0; i < sum.length; i++) sum[i] += purchase.quantity * vector[i];
            usableQuantity += purchase.quantity;
            usableIds.add(purchase.product().getId());
        }
        List<PurchaseHistoryItem> history = purchases.values().stream()
                .map(purchase -> new PurchaseHistoryItem(purchase.product().getId(),
                        purchase.product().getName(), purchase.quantity,
                        usableIds.contains(purchase.product().getId())))
                .toList();
        if (sum == null || usableQuantity <= 0) {
            return new Profile(Status.NO_USABLE_PURCHASE_EMBEDDING, null, history,
                    totalQuantity, 0, 0);
        }
        for (int i = 0; i < sum.length; i++) sum[i] /= usableQuantity;
        if (!VectorMath.isValid(sum)) {
            return new Profile(Status.NO_USABLE_PURCHASE_EMBEDDING, null, history,
                    totalQuantity, 0, 0);
        }
        return new Profile(Status.ELIGIBLE, sum, history, totalQuantity,
                usableIds.size(), usableQuantity);
    }

    public enum Status { ELIGIBLE, NO_PURCHASE_HISTORY, NO_USABLE_PURCHASE_EMBEDDING }

    public record PurchaseHistoryItem(Long productId, String productName, long purchasedQuantity,
                                      boolean embeddingUsable) {}

    public record Profile(Status status, double[] vector, List<PurchaseHistoryItem> history,
                          long totalQuantity, int usablePurchaseProducts, long usablePurchaseQuantity) {
        private static Profile noHistory() {
            return new Profile(Status.NO_PURCHASE_HISTORY, null, List.of(), 0, 0, 0);
        }
    }

    private static final class Purchase {
        private final Product product;
        private long quantity;

        private Purchase(Product product) { this.product = product; }
        private Product product() { return product; }
    }
}
