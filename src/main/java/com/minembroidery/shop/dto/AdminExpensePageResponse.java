package com.minembroidery.shop.dto;

import java.util.List;

public record AdminExpensePageResponse(
        List<ExpenseResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean first,
        boolean last,
        Double filteredTotalAmount
) {}
