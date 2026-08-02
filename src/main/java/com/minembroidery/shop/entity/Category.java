package com.minembroidery.shop.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "categories")
@Getter
@Setter
public class Category {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private Category parent;

    @Column(nullable = false)
    private String name;

    private String description;

    @Column(name = "product_type")
    private String productType;

    @Column(name = "trong_luong_mac_dinh")
    private Integer trongLuongMacDinh = 500;

    @Column(name = "is_new", nullable = false)
    private Boolean isNew = false;
}