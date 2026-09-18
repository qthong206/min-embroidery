package com.minembroidery.shop.dto;

public record AdminCustomerDetailResponse(
        AdminCustomerResponse customer,
        long addressCount
) {}
