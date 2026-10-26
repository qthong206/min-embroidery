package com.minembroidery.shop.service;

import com.minembroidery.shop.repository.ProductRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class ProductEmbeddingEventHandler {
    private static final Logger LOG = LoggerFactory.getLogger(ProductEmbeddingEventHandler.class);
    private final ProductEmbeddingService embeddings;
    private final ProductRepository products;

    public ProductEmbeddingEventHandler(ProductEmbeddingService embeddings, ProductRepository products) {
        this.embeddings = embeddings;
        this.products = products;
    }

    /**
     * Chỉ sinh embedding sau khi transaction lưu Product đã commit thành công.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void productChanged(ProductContentChangedEvent event) {
        generateSafely(event.productId());
    }

    /**
     * Khi tên category đổi, kiểm tra lại embedding của mọi Product thuộc category đó.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void categoryRenamed(CategoryRenamedEvent event) {
        for (var product : products.findByCategoryIdWithCategory(event.categoryId())) generateSafely(product.getId());
    }

    /**
     * Cô lập lỗi provider để lỗi tạo embedding không làm hỏng dữ liệu Product đã commit.
     */
    private void generateSafely(Long productId) {
        try {
            embeddings.ensureEmbedding(productId);
        } catch (RuntimeException ex) {
            LOG.warn("Product embedding generation failed for product {} ({})", productId,
                    ex.getClass().getSimpleName());
        }
    }
}
