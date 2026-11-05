package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ProductEmbedding;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.Collection;
import java.util.List;

public interface ProductEmbeddingRepository extends JpaRepository<ProductEmbedding, Long> {
    interface StatusRow {
        Long getProductId();
        String getProductName();
        String getDescription();
        String getCategoryName();
        Long getEmbeddingId();
        String getVector();
        String getModel();
        String getVersion();
        String getHash();
        Integer getDimension();
    }

    @org.springframework.data.jpa.repository.Query("select count(p) from Product p where p.isActive = true")
    long countActiveProducts();

    // Keyset paging and scalar projections keep vectors and the persistence context bounded.
    @org.springframework.data.jpa.repository.Query("select p.id as productId, p.name as productName, "
            + "p.description as description, c.name as categoryName, e.id as embeddingId, "
            + "e.embedding as vector, e.modelName as model, e.embeddingVersion as version, "
            + "e.contentHash as hash, e.embeddingDimension as dimension "
            + "from Product p left join p.category c left join ProductEmbedding e on e.product.id = p.id "
            + "where p.isActive = true and p.id > :afterId order by p.id")
    List<StatusRow> activeStatusBatch(@org.springframework.data.repository.query.Param("afterId") long afterId,
            org.springframework.data.domain.Pageable pageable);

    Optional<ProductEmbedding> findByProductId(Long productId);
    List<ProductEmbedding> findByProductIdIn(Collection<Long> productIds);
    boolean existsByProductId(Long productId);
}
