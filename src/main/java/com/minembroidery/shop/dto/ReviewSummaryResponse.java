package com.minembroidery.shop.dto;

import java.util.Map;

public record ReviewSummaryResponse(
        double averageRating,
        long reviewCount,
        Map<Integer, Long> breakdown
) {}
