package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AuthResponse;
import com.minembroidery.shop.dto.FirebaseLoginRequest;
import com.minembroidery.shop.service.FirebaseAuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;

@RestController
@Profile("!auth-mvp")
@RequestMapping("/api/auth")
public class AuthController {

    private final FirebaseAuthService firebaseAuthService;

    public AuthController(FirebaseAuthService firebaseAuthService) {
        this.firebaseAuthService = firebaseAuthService;
    }

    @PostMapping("/firebase-login")
    public ResponseEntity<AuthResponse> firebaseLogin(@Valid @RequestBody FirebaseLoginRequest request) throws Exception {
        return ResponseEntity.ok(firebaseAuthService.loginWithFirebase(request.getIdToken()));
    }
}
