package com.minembroidery.shop.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name = "product_embeddings")
@Getter
@Setter
public class ProductEmbedding {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false, unique = true)
    private Product product;

    // JSON dạng text — mảng số thực, ví dụ [0.021, -0.153, ...]
    @Column(nullable = false, columnDefinition = "JSON")
    private String embedding;

    @Column(name = "model_name")
    private String modelName;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt = LocalDateTime.now();
}