package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.FirebaseLoginRequest;
import com.minembroidery.shop.dto.LoginResponse;
import com.minembroidery.shop.service.GoogleAuthService;
import com.google.firebase.auth.FirebaseAuthException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController @Profile("auth-mvp") @RequestMapping("/api/auth")
public class GoogleAuthController {
    private final GoogleAuthService google;
    public GoogleAuthController(GoogleAuthService google) { this.google = google; }
    @PostMapping("/firebase-login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody FirebaseLoginRequest request, HttpServletRequest http)
            throws FirebaseAuthException {
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .body(google.login(request.getIdToken(), http.getRemoteAddr()));
    }
}
