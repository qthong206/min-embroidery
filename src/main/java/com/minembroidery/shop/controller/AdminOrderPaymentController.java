package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.OrderPaymentStatusUpdateRequest;
import com.minembroidery.shop.dto.OrderResponse;
import com.minembroidery.shop.exception.OrderException;
import com.minembroidery.shop.service.OrderService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Admin-only payment confirmation endpoint.
 *
 * Route: /api/admin/orders/{id}/payment-status
 * Security: Covered by SecurityConfig global rule: /api/admin/** hasRole("ADMIN")
 *
 * USER    -> 403 ACCESS_DENIED (via Spring Security)
 * Anon    -> 401 UNAUTHENTICATED (via Spring Security)
 * Missing -> 404 ORDER_NOT_FOUND (via OrderService.confirmPayment)
 */
@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderPaymentController {

    private final OrderService orderService;

    public AdminOrderPaymentController(OrderService orderService) {
        this.orderService = orderService;
    }

    /**
     * Confirm payment for an order.
     *
     * MVP: Only "PAID" is accepted as target paymentStatus.
     * Target UNCONFIRMED, UNKNOWN, or any arbitrary invalid string
     * returns 400 with stable code INVALID_PAYMENT_STATUS.
     *
     * Idempotent: PAID -> PAID returns 200 with current canonical OrderResponse.
     * Payment confirmation is independent of order.status —
     * a CANCELLED order can still be confirmed PAID (e.g., admin discovers bank
     * transfer after cancellation, for manual refund tracking).
     */
    @PutMapping("/{id}/payment-status")
    public ResponseEntity<OrderResponse> confirmPayment(@PathVariable Long id,
                                                        @RequestBody(required = false) OrderPaymentStatusUpdateRequest request) {
        if (request == null || request.getPaymentStatus() == null || request.getPaymentStatus().isBlank()) {
            throw new OrderException(400, "INVALID_PAYMENT_STATUS", "Trạng thái thanh toán không được để trống. Chỉ chấp nhận: PAID");
        }
        if (!"PAID".equalsIgnoreCase(request.getPaymentStatus().trim())) {
            throw new OrderException(400, "INVALID_PAYMENT_STATUS", "Trạng thái thanh toán không hợp lệ. Chỉ chấp nhận: PAID");
        }

        OrderResponse response = orderService.confirmPayment(id);
        return ResponseEntity.ok(response);
    }
}
