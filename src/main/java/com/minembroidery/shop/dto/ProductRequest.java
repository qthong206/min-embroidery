package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class ProductRequest {

    @NotBlank(message = "Tên sản phẩm không được để trống")
    private String name;

    private String description;
    private String mainImage;
    private List<String> subImages;   // danh sách URL ảnh phụ
    private String videoUrl;
    private Double price;
    private String size;
    private Long sizeOptionId;
    private Long categoryId;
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