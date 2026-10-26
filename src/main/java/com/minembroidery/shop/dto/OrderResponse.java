package com.minembroidery.shop.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@AllArgsConstructor
public class OrderResponse {
    private Long id;
    private String status;
    private String paymentStatus;
    private String shippingProvider;
    private String trackingCode;
    private String shippingStatus;
    private String shippingStatusDescription;
    private LocalDateTime shipmentCreatedAt;
    private LocalDateTime shippingLastSyncedAt;
    private String customerName;
    private String customerPhone;
    private String customerNote;
    private String shippingAddress;
    private String paymentMethod;
    private String qrCodeData;
    private Double shippingFee;
    private Boolean isExpressShipping;
    private Double totalAmount;
    private LocalDateTime createdAt;
    private List<OrderItemResponse> items;
}
