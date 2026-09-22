package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class OrderStatusUpdateRequest {

    @NotBlank(message = "Trạng thái đơn hàng không được để trống")
    @Pattern(regexp = "(?i)^(PENDING|PROCESSING|SHIPPING|COMPLETED|CANCELLED)$",
             message = "Trạng thái đơn hàng không hợp lệ. Chỉ chấp nhận: PENDING, PROCESSING, SHIPPING, COMPLETED, CANCELLED")
    private String status; // PENDING, PROCESSING, SHIPPING, COMPLETED, CANCELLED — PAID đã tách sang paymentStatus
}
