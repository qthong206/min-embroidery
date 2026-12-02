package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ShippingFeeRequest {

    @NotBlank(message = "Tỉnh/thành không được để trống")
    private String province;

    private String district;

    @NotBlank(message = "Phường/xã không được để trống")
    private String ward;

    private Boolean isExpress;
}