package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AddressRequest {

    @NotBlank(message = "Tên người nhận không được để trống")
    private String customerName;

    @NotBlank(message = "Số điện thoại không được để trống")
    private String phone;

    @NotBlank(message = "Tỉnh/thành không được để trống")
    private String province;

    private String district;

    @NotBlank(message = "Phường/xã không được để trống")
    private String ward;

    private String detailAddress;
    private Boolean isDefault;
}