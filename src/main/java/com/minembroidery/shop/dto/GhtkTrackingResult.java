package com.minembroidery.shop.dto;

import com.minembroidery.shop.entity.Order;

public record GhtkTrackingResult(
        String trackingCode,
        String providerStatus,
        String description,
        Order.ShippingStatus normalizedStatus
) {}
