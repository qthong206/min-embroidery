package com.minembroidery.shop.config;

import com.minembroidery.shop.security.JwtAuthFilter;
import com.minembroidery.shop.security.SecurityErrorWriter;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, SecurityErrorWriter errors, org.springframework.core.env.Environment environment) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(errorsConfig -> errorsConfig
                        .authenticationEntryPoint((request, response, ex) ->
                                errors.write(response, 401, "UNAUTHENTICATED", "Vui lòng đăng nhập."))
                        .accessDeniedHandler((request, response, ex) ->
                                errors.write(response, 403, "ACCESS_DENIED", "Bạn không có quyền thực hiện thao tác này.")))
                .authorizeHttpRequests(auth -> {
                    if (environment.matchesProfiles("auth-mvp")) {
                        auth.requestMatchers(HttpMethod.POST, "/api/auth/login",
                                "/api/auth/forgot-password", "/api/auth/reset-password").permitAll();
                    }
                    auth
                        // Public — không cần đăng nhập
                        .requestMatchers(HttpMethod.POST, "/api/auth/firebase-login", "/api/auth/register",
                                "/api/auth/verify-email", "/api/auth/resend-verification").permitAll()

                        // Category — đọc công khai, sửa chỉ Admin
                        .requestMatchers(HttpMethod.GET, "/api/categories", "/api/categories/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/categories", "/api/categories/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/categories", "/api/categories/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/categories", "/api/categories/**").hasRole("ADMIN")

                        // Product — đọc công khai, sửa chỉ Admin
                        .requestMatchers(HttpMethod.GET, "/api/products", "/api/products/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/product-images/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/recommendations").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/recommendations/views/*").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/chat/messages").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/chat/conversations/*/messages").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/products", "/api/products/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/products", "/api/products/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/products", "/api/products/**").hasRole("ADMIN")

                        // Review — quyền viết dựa trên đơn hàng COMPLETED của chính tài khoản.
                        .requestMatchers(HttpMethod.GET, "/api/reviews/me", "/api/reviews/eligibility/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/reviews/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/reviews/**").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/reviews/**").authenticated()
                        .requestMatchers(HttpMethod.DELETE, "/api/reviews/**").authenticated()

                        // Shipping — ai đăng nhập cũng tra được phí ship
                        .requestMatchers(HttpMethod.POST, "/api/shipping/calculate").authenticated()

                        // Order — user tạo đơn/xem đơn của mình, Admin xem tất cả + đổi trạng thái
                        .requestMatchers(HttpMethod.POST, "/api/orders").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/orders/*/cancel").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/orders/my").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/orders/*/status").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/orders").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/orders/*").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/orders/*/status").hasRole("ADMIN")

                        // Route riêng cho Admin (dashboard, quản lý...)
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")

                        // Còn lại: bắt buộc đăng nhập (User hoặc Admin đều được)
                        .anyRequest().authenticated();
                })
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of("http://localhost:5173"));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }
}
