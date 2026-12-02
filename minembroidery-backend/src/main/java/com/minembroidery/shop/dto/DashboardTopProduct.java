package com.minembroidery.shop.dto;

public record DashboardTopProduct(
        Long productId,
        String productName,
        Long quantitySold,
        Double revenueContribution
) {}
