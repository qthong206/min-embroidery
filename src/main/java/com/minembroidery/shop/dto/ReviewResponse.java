package com.minembroidery.shop.dto;

import java.time.LocalDateTime;

public record ReviewResponse(
        Long id,
        Long productId,
        Integer rating,
        String comment,
        String reviewerName,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
