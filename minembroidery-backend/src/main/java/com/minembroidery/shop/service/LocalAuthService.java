package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.LoginRequest;
import com.minembroidery.shop.dto.LoginResponse;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.AuthUserRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.AuthRateLimiter;
import com.minembroidery.shop.security.MvpJwtService;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

@Service
@Profile("auth-mvp")
public class LocalAuthService {
    private final UserRepository users;
    private final AuthUserRepository authUsers;
    private final PasswordEncoder passwords;
    private final MvpJwtService jwt;
    private final AuthRateLimiter limiter;
    private final String dummyHash;

    public LocalAuthService(UserRepository users, AuthUserRepository authUsers,
                            PasswordEncoder passwords, MvpJwtService jwt, AuthRateLimiter limiter) {
        this.users = users;
        this.authUsers = authUsers;
        this.passwords = passwords;
        this.jwt = jwt;
        this.limiter = limiter;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    public LoginResponse login(LoginRequest request, String ip) {
        limiter.acquire("login-ip:" + ip, 60, 60);
        limiter.acquire("login-email:" + request.getEmail(), 10, 60);
        String raw = request.getPassword();
        if (raw.getBytes(StandardCharsets.UTF_8).length > 72 || raw.indexOf('\0') >= 0) {
            throw invalidCredentials();
        }
        User user = users.findByEmail(request.getEmail()).orElse(null);
        boolean eligible = user != null && user.getAuthProvider() == User.AuthProvider.LOCAL
                && user.getPasswordHash() != null;
        boolean matches;
        try {
            // Missing/Google-only accounts still pay the BCrypt cost.
            matches = passwords.matches(raw, eligible ? user.getPasswordHash() : dummyHash);
        } catch (IllegalArgumentException ex) {
            throw invalidCredentials();
        }
        if (!eligible || !matches) throw invalidCredentials();
        if (user.getStatus() == User.UserStatus.DISABLED) {
            throw new AuthFlowException(403, "ACCOUNT_DISABLED", "Tài khoản đã bị vô hiệu hóa.");
        }
        if (user.getStatus() != User.UserStatus.ACTIVE) {
            throw new AuthFlowException(403, "EMAIL_NOT_VERIFIED", "Vui lòng xác minh email.");
        }
        return new LoginResponse(jwt.issue(user), jwt.getTtlSeconds(),
                new LoginResponse.LoginUser(user.getId(), user.getFullName(), user.getEmail(), user.getRole().name()));
    }

    public void logout(Long userId) {
        if (authUsers.incrementTokenVersion(userId) != 1) {
            throw new AuthFlowException(401, "TOKEN_INVALID", "Thông tin đăng nhập không hợp lệ.");
        }
    }

    private AuthFlowException invalidCredentials() {
        return new AuthFlowException(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
    }
}
