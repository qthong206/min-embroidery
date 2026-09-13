package com.minembroidery.shop.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@AllArgsConstructor
public class ShippingFeeResponse {
    private Double fee;
    private String deliveryType;
    private String note; // "Thời gian giao hàng dự kiến chưa bao gồm thời gian làm sản phẩm"
}