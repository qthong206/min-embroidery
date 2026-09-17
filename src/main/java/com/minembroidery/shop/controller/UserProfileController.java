package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.UpdateProfileRequest;
import com.minembroidery.shop.dto.UserProfileResponse;
import com.minembroidery.shop.service.UserProfileService;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController @Profile("auth-mvp") @RequestMapping("/api/users/me")
public class UserProfileController {
    private final UserProfileService profiles;
    public UserProfileController(UserProfileService profiles) { this.profiles=profiles; }
    @GetMapping
    public ResponseEntity<UserProfileResponse> get(Authentication auth) {
        return ResponseEntity.ok().header("Cache-Control","no-store").body(profiles.get((Long)auth.getPrincipal()));
    }
    @PatchMapping
    public ResponseEntity<UserProfileResponse> patch(Authentication auth, @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok().header("Cache-Control","no-store").body(profiles.update((Long)auth.getPrincipal(),request));
    }
}
