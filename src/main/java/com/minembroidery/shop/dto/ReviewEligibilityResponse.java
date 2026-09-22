package com.minembroidery.shop.dto;

public record ReviewEligibilityResponse(
        boolean eligible,
        ReviewResponse review
) {}
