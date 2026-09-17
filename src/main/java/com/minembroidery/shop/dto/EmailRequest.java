package com.minembroidery.shop.dto;
import jakarta.validation.constraints.*;
import java.util.Locale;
public class EmailRequest extends StrictAuthRequest {
    @NotBlank @Email @Size(max=255)
    private String email;
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email == null ? null : email.trim().toLowerCase(Locale.ROOT); }
}
