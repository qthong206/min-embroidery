package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class OrderRequest {

    @NotNull(message = "Vui lòng chọn địa chỉ giao hàng")
    private Long addressId;

    @NotBlank(message = "Vui lòng chọn phương thức thanh toán")
    @Pattern(regexp = "(?i)^(COD|VIETQR)$", message = "Phương thức thanh toán không hợp lệ. Chỉ chấp nhận: COD, VIETQR")
    private String paymentMethod; // "VIETQR" hoặc "COD"

    private Boolean isExpressShipping;
    private String customerNote;
}