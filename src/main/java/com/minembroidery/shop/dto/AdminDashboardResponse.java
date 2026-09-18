package com.minembroidery.shop.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record AdminDashboardResponse(
        LocalDate from,
        LocalDate to,
        Double completedRevenue,
        Double expenseTotal,
        Double estimatedNet,
        Long totalOrders,
        Long completedOrders,
        Long cancelledOrders,
        Long newCustomers,
        Map<String, Long> orderStatusBreakdown,
        List<DashboardDailyPoint> dailySeries,
        List<DashboardTopProduct> topProducts
) {}
