package com.minembroidery.shop.security;

import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.exception.AuthFlowException;
import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Date;
import java.util.List;

@Service
@Profile("auth-mvp")
public class MvpJwtService {
    private final SecretKey key;
    private final JwtParser parser;
    private final Clock clock;
    private final UserRepository users;
    private final String issuer;
    private final String audience;
    private final long ttlSeconds;

    public MvpJwtService(@Value("${jwt.secret}") String secret,
                         @Value("${auth.jwt.issuer:minembroidery-api}") String issuer,
                         @Value("${auth.jwt.audience:minembroidery-client}") String audience,
                         @Value("${auth.jwt.ttl-seconds:3600}") long ttlSeconds,
                         Clock clock, UserRepository users) {
        if (issuer.isBlank() || audience.isBlank() || ttlSeconds <= 0 || ttlSeconds > 86400) {
            throw new IllegalArgumentException("Invalid JWT configuration");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.issuer = issuer;
        this.audience = audience;
        this.ttlSeconds = ttlSeconds;
        this.clock = clock;
        this.users = users;
        this.parser = Jwts.parser().verifyWith(key).requireIssuer(issuer).requireAudience(audience)
                .clock(() -> Date.from(clock.instant())).build();
    }

    public long getTtlSeconds() { return ttlSeconds; }

    public String issue(User user) {
        var now = clock.instant();
        return Jwts.builder().subject(user.getId().toString())
                .claim("tokenVersion", user.getTokenVersion())
                .issuer(issuer).audience().add(audience).and()
                .issuedAt(Date.from(now)).expiration(Date.from(now.plusSeconds(ttlSeconds)))
                .signWith(key).compact();
    }

    public UsernamePasswordAuthenticationToken authenticate(String token) {
        Claims claims = parser.parseSignedClaims(token).getPayload();
        String subject = claims.getSubject();
        Object version = claims.get("tokenVersion");
        if (subject == null || !subject.matches("[1-9][0-9]*")
                || !(version instanceof Integer || version instanceof Long)
                || ((Number) version).longValue() < 0
                || claims.getIssuedAt() == null || claims.getExpiration() == null
                || claims.getIssuedAt().after(Date.from(clock.instant()))
                || !claims.getExpiration().after(claims.getIssuedAt())) {
            throw new IllegalArgumentException("Invalid JWT claims");
        }
        if (!claims.getExpiration().after(Date.from(clock.instant()))) {
            throw new ExpiredJwtException(null, claims, "Expired JWT");
        }
        User user = users.findById(Long.parseLong(subject))
                .orElseThrow(() -> new IllegalArgumentException("Invalid JWT identity"));
        // Reject revoked credentials before revealing current account state.
        if (!Long.valueOf(((Number) version).longValue()).equals(user.getTokenVersion())) {
            throw new IllegalArgumentException("Revoked JWT");
        }
        if (user.getStatus() == User.UserStatus.DISABLED) {
            throw new AuthFlowException(403, "ACCOUNT_DISABLED", "Tài khoản đã bị vô hiệu hóa.");
        }
        if (user.getStatus() != User.UserStatus.ACTIVE) {
            throw new AuthFlowException(403, "EMAIL_NOT_VERIFIED", "Vui lòng xác minh email.");
        }
        if (user.getRole() == null) throw new IllegalArgumentException("Invalid user role");
        // Preserve Long principal expected by Cart/Order/Address; role comes only from the DB.
        return new UsernamePasswordAuthenticationToken(user.getId(), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));
    }
}
