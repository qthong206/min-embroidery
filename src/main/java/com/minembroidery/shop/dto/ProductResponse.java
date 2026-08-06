package com.minembroidery.shop.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
@AllArgsConstructor
public class ProductResponse {
    private Long id;
    private String name;
    private String description;
    private String mainImage;
    private List<String> subImages;
    private String videoUrl;
    private Double price;
    private String size;
    private Long sizeOptionId;
    private String sizeOptionName;
    private Long categoryId;
    private String categoryName;
    private Integer stock;
    private Integer trongLuongRieng;
    private String completionTime;
    private String customerNote;
    private String adminNote;
    private Double discountPercent;
    private Boolean enableDiscount;
    private Boolean isNew;
    private Boolean isActive;
}