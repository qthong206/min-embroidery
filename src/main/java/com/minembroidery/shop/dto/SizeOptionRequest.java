package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class SizeOptionRequest {
    @NotBlank(message = "Tên kích thước không được để trống")
    private String name;

    @NotNull(message = "Danh mục không được để trống")
    private Long categoryId;
}
