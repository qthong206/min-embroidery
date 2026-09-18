package com.minembroidery.shop.dto;

public interface CustomerOrderSummary {
    Long getUserId();
    Long getOrderCount();
    Long getCompletedOrderCount();
    Double getCompletedSpent();
}
