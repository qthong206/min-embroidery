package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

/**
 * Request DTO for admin payment confirmation.
 *
 * MVP: Only "PAID" is accepted as target.
 * UNCONFIRMED and UNKNOWN are rejected to prevent accidental downgrade
 * or mis-use of this endpoint as a general payment state setter.
 *
 * Allowed transitions (enforced in OrderService):
 *   UNCONFIRMED -> PAID
 *   UNKNOWN     -> PAID  (reconcile legacy ambiguous rows)
 *   PAID        -> PAID  (idempotent — no mutation, 200 OK)
 */
@Getter
@Setter
public class OrderPaymentStatusUpdateRequest {

    @NotBlank(message = "Trạng thái thanh toán không được để trống")
    @Pattern(regexp = "(?i)^PAID$",
             message = "Chỉ chấp nhận giá trị: PAID")
    private String paymentStatus;
}
