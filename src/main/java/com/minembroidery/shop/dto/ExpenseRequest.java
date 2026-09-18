package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.LocalDate;

public record ExpenseRequest(
        @NotBlank(message = "Tên khoản chi không được để trống")
        String name,

        @NotNull(message = "Số tiền không được để trống")
        @Positive(message = "Số tiền phải lớn hơn 0")
        Double amount,

        @NotNull(message = "Ngày chi không được để trống")
        LocalDate date,

        String note
) {}
