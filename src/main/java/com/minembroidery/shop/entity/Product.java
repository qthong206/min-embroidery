package com.minembroidery.shop.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.util.List;

@Entity
@Table(name = "products")
@Getter
@Setter
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "main_image", columnDefinition = "LONGTEXT")
    private String mainImage;

    @Column(name = "video_url", columnDefinition = "LONGTEXT")
    private String videoUrl;

    private Double price;
    private String size;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "size_option_id")
    private SizeOption sizeOption;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Category category;

    private Integer stock = 0;

    @Column(name = "trong_luong_rieng")
    private Integer trongLuongRieng;

    @Column(name = "completion_time")
    private String completionTime;

    @Column(name = "customer_note", columnDefinition = "TEXT")
    private String customerNote;

    @Column(name = "admin_note", columnDefinition = "TEXT")
    private String adminNote;

    @Column(name = "discount_percent")
    private Double discountPercent = 0.0;

    @Column(name = "enable_discount")
    private Boolean enableDiscount = false;

    @Column(name = "is_new")
    private Boolean isNew = false;

    @Column(name = "is_active")
    private Boolean isActive = true;

    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ProductImage> images;
}