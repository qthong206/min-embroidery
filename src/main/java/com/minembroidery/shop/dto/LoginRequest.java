package com.minembroidery.shop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class LoginRequest extends EmailRequest {
    @NotBlank @Size(max = 72)
    private String password;
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
}
