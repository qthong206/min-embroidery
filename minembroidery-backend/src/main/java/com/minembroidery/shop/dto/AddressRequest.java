package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AddressRequest {

    @NotBlank(message = "Tên người nhận không được để trống")
    private String customerName;

    @NotBlank(message = "Số điện thoại không được để trống")
    @Pattern(
        regexp = "^\\s*\\+?(?:[\\s.-]*\\d){9,11}[\\s.-]*$",
        message = "Số điện thoại không hợp lệ (cần từ 9 đến 11 chữ số)"
    )
    private String phone;

    @NotBlank(message = "Tỉnh/thành không được để trống")
    private String province;

    private String district;

    @NotBlank(message = "Phường/xã không được để trống")
    private String ward;

    private String detailAddress;
    private Boolean isDefault;
}