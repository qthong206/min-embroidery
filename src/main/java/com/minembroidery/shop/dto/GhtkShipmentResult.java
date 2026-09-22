package com.minembroidery.shop.dto;

import com.minembroidery.shop.entity.Order;

public record GhtkShipmentResult(
        String trackingCode,
        String providerStatus,
        String description,
        Order.ShippingStatus normalizedStatus
) {}
