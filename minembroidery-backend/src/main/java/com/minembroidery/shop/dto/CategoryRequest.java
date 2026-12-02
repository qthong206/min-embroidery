package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CategoryRequest {

    @NotBlank(message = "Tên danh mục không được để trống")
    private String name;

    private String description;

    @NotNull(message = "Khối lượng mặc định không được để trống")
    @Positive(message = "Khối lượng mặc định phải là số nguyên dương")
    private Integer trongLuongMacDinh;
    private Boolean isNew;
}
