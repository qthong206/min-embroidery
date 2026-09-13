package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AuthResponse;
import com.minembroidery.shop.dto.FirebaseLoginRequest;
import com.minembroidery.shop.service.FirebaseAuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final FirebaseAuthService firebaseAuthService;

    public AuthController(FirebaseAuthService firebaseAuthService) {
        this.firebaseAuthService = firebaseAuthService;
    }

    @PostMapping("/firebase-login")
    public ResponseEntity<AuthResponse> firebaseLogin(@RequestBody FirebaseLoginRequest request) throws Exception {
        if (request.getIdToken() == null || request.getIdToken().isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(firebaseAuthService.loginWithFirebase(request.getIdToken()));
    }
}