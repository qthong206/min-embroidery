package com.minembroidery.shop.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReviewRequest(
        @NotNull(message = "Vui lòng chọn số sao.")
        @Min(value = 1, message = "Số sao phải từ 1 đến 5.")
        @Max(value = 5, message = "Số sao phải từ 1 đến 5.")
        Integer rating,
        @Size(max = 2000, message = "Nội dung đánh giá không được vượt quá 2000 ký tự.")
        String comment
) {}
