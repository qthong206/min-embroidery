package com.minembroidery.shop.dto;

import java.time.LocalDateTime;

public record AdminCustomerResponse(
        Long id,
        String fullName,
        String email,
        String phone,
        String avatar,
        String status,
        String authProvider,
        boolean emailVerified,
        LocalDateTime createdAt,
        long orderCount,
        long completedOrderCount,
        Double completedSpent
) {}
