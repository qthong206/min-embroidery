package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;

public record AdminCustomerStatusRequest(
        @NotBlank(message = "Trạng thái không được để trống")
        String status
) {}
