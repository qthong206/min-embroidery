package com.minembroidery.shop.dto;

import java.util.List;

public record GhtkShipmentRequest(List<Product> products, ShipmentOrder order) {
    public record Product(String name, double weight, int quantity, long price) {}

    public record ShipmentOrder(
            String id,
            String recipientName,
            String recipientPhone,
            String address,
            String province,
            String district,
            String ward,
            long codAmount,
            long declaredValue,
            boolean express
    ) {}
}
