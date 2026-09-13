package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class OrderStatusUpdateRequest {

    @NotBlank
    private String status; // PENDING, PAID, PROCESSING, SHIPPING, COMPLETED, CANCELLED
}