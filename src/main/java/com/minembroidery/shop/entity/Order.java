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

    @Column(name = "snap_ward")
    private String snapWard;

    @Column(name = "snap_detail_address", columnDefinition = "TEXT")
    private String snapDetailAddress;

    @Column(name = "payment_method")
    private String paymentMethod;

    @Column(name = "qr_code_data", columnDefinition = "TEXT")
    private String qrCodeData;

    private String status;

    @Column(name = "shipping_fee")
    private Double shippingFee;

    @Column(name = "is_express_shipping")
    private Boolean isExpressShipping = false;

    @Column(name = "total_amount")
    private Double totalAmount;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items;
}