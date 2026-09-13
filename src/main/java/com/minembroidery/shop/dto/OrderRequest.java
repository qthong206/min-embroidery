package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class OrderRequest {

    @NotNull(message = "Vui lòng chọn địa chỉ giao hàng")
    private Long addressId;

    @NotBlank(message = "Vui lòng chọn phương thức thanh toán")
    private String paymentMethod; // "VIETQR" hoặc "COD"

    private Boolean isExpressShipping;
    private String customerNote;
}