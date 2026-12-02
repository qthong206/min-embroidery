package com.minembroidery.shop.dto;
import jakarta.validation.constraints.*;
public class VerifyEmailRequest extends EmailRequest {
    @NotBlank @Pattern(regexp="[0-9]{6}") private String otp;
    public String getOtp() { return otp; }
    public void setOtp(String value) { otp = value; }
}
