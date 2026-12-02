package com.minembroidery.shop.dto;
import jakarta.validation.constraints.*;
public class RegisterRequest extends EmailRequest {
    @NotBlank @Size(max=255) private String fullName;
    @NotBlank @Size(max=72) private String password;
    public String getFullName() { return fullName; }
    public void setFullName(String value) { fullName = value == null ? null : value.trim(); }
    public String getPassword() { return password; }
    public void setPassword(String value) { password = value; }
}
