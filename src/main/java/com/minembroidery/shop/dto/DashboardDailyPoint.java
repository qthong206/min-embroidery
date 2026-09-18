package com.minembroidery.shop.dto;

import java.time.LocalDate;

public record DashboardDailyPoint(
        LocalDate date,
        Double completedRevenue,
        Double expenseTotal
) {}
