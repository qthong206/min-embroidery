package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.LoginRequest;
import com.minembroidery.shop.dto.LoginResponse;
import com.minembroidery.shop.service.LocalAuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("auth-mvp")
@RequestMapping("/api/auth")
public class LocalAuthController {
    private final LocalAuthService auth;
    public LocalAuthController(LocalAuthService auth) { this.auth = auth; }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest servlet) {
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .body(auth.login(request, servlet.getRemoteAddr()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(Authentication authentication) {
        auth.logout((Long) authentication.getPrincipal());
        return ResponseEntity.noContent().header("Cache-Control", "no-store").build();
    }
}
