package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.OrderResponse;
import com.minembroidery.shop.service.OrderService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderShipmentController {
    private final OrderService orderService;

    public AdminOrderShipmentController(OrderService orderService) {
        this.orderService = orderService;
    }

    @PostMapping("/{id}/shipment")
    public ResponseEntity<OrderResponse> create(@PathVariable Long id) {
        return ResponseEntity.ok(orderService.createShipment(id));
    }

    @PostMapping("/{id}/shipment/refresh")
    public ResponseEntity<OrderResponse> refresh(@PathVariable Long id) {
        return ResponseEntity.ok(orderService.refreshShipment(id));
    }
}
