package com.minembroidery.shop.dto;

/** Explicit response allowlist; never serialize User or security metadata. */
public record UserProfileResponse(Long id, String fullName, String email, String phone,
        String avatar, String role, String authProvider, boolean emailVerified) {}
