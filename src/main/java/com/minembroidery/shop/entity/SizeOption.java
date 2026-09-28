package com.minembroidery.shop.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "size_options", uniqueConstraints = {
        @UniqueConstraint(name = "uk_size_options_category_name", columnNames = {"category_id", "name"})
})
@Getter
@Setter
public class SizeOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    /** Legacy classification retained during the safe data transition. */
    @Column(name = "product_type", nullable = false)
    private String productType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Category category;
}
