package com.minembroidery.shop.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "orders")
@Getter
@Setter
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "address_id")
    private Address address;

    @Column(name = "customer_name")
    private String customerName;

    @Column(name = "customer_phone")
    private String customerPhone;

    @Column(name = "customer_note", columnDefinition = "TEXT")
    private String customerNote;

    @Column(name = "shipping_address")
    private String shippingAddress;

    @Column(name = "snap_province")
    private String snapProvince;

    @Column(name = "snap_district")
    private String snapDistrict;

    @Column(name = "snap_ward")
    private String snapWard;

    @Column(name = "snap_detail_address", columnDefinition = "TEXT")
    private String snapDetailAddress;

    @Column(name = "payment_method")
    private String paymentMethod;

    @Column(name = "qr_code_data", columnDefinition = "TEXT")
    private String qrCodeData;

    private String status;

    /**
     * Payment lifecycle status — independent from fulfillment order.status.
     *
     * UNCONFIRMED : No payment confirmation recorded in the system yet.
     *               All new orders start here. Used for both COD and VIETQR.
     * PAID        : Admin has manually confirmed payment received
     *               (bank transfer verified for VIETQR, or COD cash collected).
     * UNKNOWN     : Legacy rows whose payment history was lost during migration
     *               (fulfillment advanced past PENDING without going through PAID).
     *               Admin can reconcile these to PAID later.
     */
    public enum PaymentStatus {
        UNKNOWN,
        UNCONFIRMED,
        PAID
    }

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status", nullable = false, length = 32)
    private PaymentStatus paymentStatus = PaymentStatus.UNCONFIRMED;

    public enum ShippingStatus {
        CREATED,
        PICKING,
        IN_TRANSIT,
        DELIVERED,
        FAILED,
        CANCELLED,
        UNKNOWN
    }

    @Column(name = "shipping_provider", length = 32)
    private String shippingProvider;

    @Column(name = "tracking_code", length = 100)
    private String trackingCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "shipping_status", length = 32)
    private ShippingStatus shippingStatus;

    @Column(name = "shipping_provider_status", length = 64)
    private String shippingProviderStatus;

    @Column(name = "shipping_status_description", length = 500)
    private String shippingStatusDescription;

    @Column(name = "shipment_created_at")
    private LocalDateTime shipmentCreatedAt;

    @Column(name = "shipping_last_synced_at")
    private LocalDateTime shippingLastSyncedAt;

    @Column(name = "shipping_fee")
    private Double shippingFee;

    @Column(name = "is_express_shipping")
    private Boolean isExpressShipping = false;

    @Column(name = "total_amount")
    private Double totalAmount;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items;
}
