package com.minembroidery.shop.dto;

import java.time.LocalDate;

public record ExpenseResponse(
        Long id,
        String name,
        Double amount,
        LocalDate date,
        String note
) {}
