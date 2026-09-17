package com.minembroidery.shop.dto;

/** Explicit allowlist: never serialize the persistence entity or credentials. */
public class LoginResponse {
    private final String accessToken;
    private final long expiresIn;
    private final LoginUser user;
    public LoginResponse(String accessToken, long expiresIn, LoginUser user) {
        this.accessToken = accessToken;
        this.expiresIn = expiresIn;
        this.user = user;
    }
    public String getAccessToken() { return accessToken; }
    public String getTokenType() { return "Bearer"; }
    public long getExpiresIn() { return expiresIn; }
    public LoginUser getUser() { return user; }
    public record LoginUser(Long id, String fullName, String email, String role) {}
}
