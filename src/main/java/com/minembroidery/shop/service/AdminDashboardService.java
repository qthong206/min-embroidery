package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.AdminDashboardResponse;
import com.minembroidery.shop.dto.DashboardDailyPoint;
import com.minembroidery.shop.dto.DashboardTopProduct;
import com.minembroidery.shop.exception.DashboardException;
import com.minembroidery.shop.repository.ExpenseRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class AdminDashboardService {

    private final OrderRepository orderRepository;
    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;

    public AdminDashboardService(OrderRepository orderRepository,
                                 ExpenseRepository expenseRepository,
                                 UserRepository userRepository) {
        this.orderRepository = orderRepository;
        this.expenseRepository = expenseRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public AdminDashboardResponse getDashboard(LocalDate from, LocalDate to) {
        LocalDate effectiveTo = (to != null) ? to : LocalDate.now();
        LocalDate effectiveFrom = (from != null) ? from : effectiveTo.minusDays(29);

        if (effectiveFrom.isAfter(effectiveTo)) {
            throw new DashboardException(400, "INVALID_DASHBOARD_RANGE", "Ngày bắt đầu không được lớn hơn ngày kết thúc.");
        }

        if (ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) > 366) {
            throw new DashboardException(400, "INVALID_DASHBOARD_RANGE", "Khoảng thời gian thống kê không được vượt quá 366 ngày.");
        }

        LocalDateTime startDateTime = effectiveFrom.atStartOfDay();
        LocalDateTime endDateTime = effectiveTo.atTime(LocalTime.MAX);

        // 1. Overall Financials
        Double completedRevenue = orderRepository.getCompletedRevenueBetween(startDateTime, endDateTime);
        if (completedRevenue == null) completedRevenue = 0.0;

        Double expenseTotal = expenseRepository.getExpenseTotalBetween(effectiveFrom, effectiveTo);
        if (expenseTotal == null) expenseTotal = 0.0;

        Double estimatedNet = completedRevenue - expenseTotal;

        // 2. Order Status Breakdown (5 fulfillment statuses — PAID removed)
        Map<String, Long> statusMap = new LinkedHashMap<>();
        statusMap.put("PENDING", 0L);
        statusMap.put("PROCESSING", 0L);
        statusMap.put("SHIPPING", 0L);
        statusMap.put("COMPLETED", 0L);
        statusMap.put("CANCELLED", 0L);

        List<Object[]> statusCounts = orderRepository.countOrdersByStatusBetween(startDateTime, endDateTime);
        long totalOrders = 0L;
        for (Object[] row : statusCounts) {
            String status = (String) row[0];
            Long count = (row[1] != null) ? ((Number) row[1]).longValue() : 0L;
            if (status != null && statusMap.containsKey(status)) {
                statusMap.put(status, count);
            }
            totalOrders += count;
        }
        long completedOrders = statusMap.getOrDefault("COMPLETED", 0L);
        long cancelledOrders = statusMap.getOrDefault("CANCELLED", 0L);

        // 3. New Customers
        Long newCustomers = userRepository.countNewCustomersBetween(startDateTime, endDateTime);
        if (newCustomers == null) newCustomers = 0L;

        // 4. Daily Series (Revenue & Expenses)
        Map<LocalDate, Double> dailyRevenueMap = new HashMap<>();
        List<Object[]> dailyRevenues = orderRepository.getDailyCompletedRevenueBetween(startDateTime, endDateTime);
        for (Object[] row : dailyRevenues) {
            if (row[0] != null) {
                LocalDate date = LocalDate.parse(row[0].toString().substring(0, 10));
                Double rev = (row[1] != null) ? ((Number) row[1]).doubleValue() : 0.0;
                dailyRevenueMap.put(date, rev);
            }
        }

        Map<LocalDate, Double> dailyExpenseMap = new HashMap<>();
        List<Object[]> dailyExpenses = expenseRepository.getDailyExpensesBetween(effectiveFrom, effectiveTo);
        for (Object[] row : dailyExpenses) {
            if (row[0] != null) {
                LocalDate date = LocalDate.parse(row[0].toString().substring(0, 10));
                Double exp = (row[1] != null) ? ((Number) row[1]).doubleValue() : 0.0;
                dailyExpenseMap.put(date, exp);
            }
        }

        List<DashboardDailyPoint> dailySeries = new ArrayList<>();
        for (LocalDate d = effectiveFrom; !d.isAfter(effectiveTo); d = d.plusDays(1)) {
            Double dayRev = dailyRevenueMap.getOrDefault(d, 0.0);
            Double dayExp = dailyExpenseMap.getOrDefault(d, 0.0);
            dailySeries.add(new DashboardDailyPoint(d, dayRev, dayExp));
        }

        // 5. Top 5 Products in COMPLETED orders
        List<Object[]> topProductRows = orderRepository.getTopProductsBetween(startDateTime, endDateTime, PageRequest.of(0, 5));
        List<DashboardTopProduct> topProducts = new ArrayList<>();
        for (Object[] row : topProductRows) {
            Long productId = ((Number) row[0]).longValue();
            String productName = (String) row[1];
            Long quantitySold = (row[2] != null) ? ((Number) row[2]).longValue() : 0L;
            Double revenueContribution = (row[3] != null) ? ((Number) row[3]).doubleValue() : 0.0;
            topProducts.add(new DashboardTopProduct(productId, productName, quantitySold, revenueContribution));
        }

        return new AdminDashboardResponse(
                effectiveFrom,
                effectiveTo,
                completedRevenue,
                expenseTotal,
                estimatedNet,
                totalOrders,
                completedOrders,
                cancelledOrders,
                newCustomers,
                statusMap,
                dailySeries,
                topProducts
        );
    }
}
