package com.minembroidery.shop.dto;

import lombok.Getter;
import lombok.Setter;
import jakarta.validation.constraints.NotBlank;

@Getter
@Setter
public class FirebaseLoginRequest {
    @NotBlank
    private String idToken;
}
