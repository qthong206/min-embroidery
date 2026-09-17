package com.minembroidery.shop.security;

import jakarta.servlet.FilterChain;
import org.springframework.beans.factory.ObjectProvider;
import com.minembroidery.shop.exception.AuthFlowException;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final SecurityErrorWriter errors;
    private final MvpJwtService mvp;

    public JwtAuthFilter(JwtUtil jwtUtil, SecurityErrorWriter errors, ObjectProvider<MvpJwtService> mvp) {
        this.jwtUtil = jwtUtil;
        this.errors = errors;
        this.mvp = mvp.getIfAvailable();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Axios currently sends old JWTs even to Firebase login. A stale app JWT must not block re-login.
        String path = request.getServletPath();
        if (path.isEmpty()) path = request.getRequestURI().substring(request.getContextPath().length());
        return "POST".equals(request.getMethod()) && List.of("/api/auth/firebase-login", "/api/auth/register", "/api/auth/verify-email",
                "/api/auth/resend-verification").contains(path)
                || (mvp != null && "POST".equals(request.getMethod()) && List.of("/api/auth/login", "/api/auth/forgot-password", "/api/auth/reset-password").contains(path));
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(7);

        try {
            if (mvp != null) {
                var authentication = mvp.authenticate(token);
                authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            } else {
                boolean valid = jwtUtil.isTokenValid(token);

                if (valid && SecurityContextHolder.getContext().getAuthentication() == null) {
                    Long userId = jwtUtil.extractUserId(token);
                    String role = jwtUtil.extractRole(token);
                    if (role == null || !List.of("ADMIN", "USER").contains(role) || userId <= 0) {
                        throw new IllegalArgumentException("Invalid JWT identity");
                    }

                    var authorities = List.of(new SimpleGrantedAuthority("ROLE_" + role));
                    var authToken = new UsernamePasswordAuthenticationToken(userId, null, authorities);
                    authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                }
            }
        } catch (AuthFlowException e) {
            SecurityContextHolder.clearContext();
            errors.write(response, e.getStatus(), e.getCode(), e.getMessage());
            return;
        } catch (ExpiredJwtException e) {
            SecurityContextHolder.clearContext();
            errors.write(response, 401, "TOKEN_EXPIRED", "Phiên đăng nhập đã hết hạn.");
            return;
        } catch (JwtException | IllegalArgumentException e) {
            SecurityContextHolder.clearContext();
            errors.write(response, 401, "TOKEN_INVALID", "Thông tin đăng nhập không hợp lệ.");
            return;
        }

        filterChain.doFilter(request, response);
    }
}
