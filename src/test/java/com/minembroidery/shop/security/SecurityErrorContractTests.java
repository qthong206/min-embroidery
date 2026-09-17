package com.minembroidery.shop.security;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.AuthResponse;
import com.minembroidery.shop.service.FirebaseAuthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityErrorContractTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean FirebaseAuthService firebaseAuthService;
    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired PasswordEncoder encoder;

    @Test void unauthenticatedAndForbiddenAreJson() throws Exception {
        mvc.perform(get("/api/cart")).andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
            .andExpect(jsonPath("$.fieldErrors").isMap());
        mvc.perform(get("/api/orders").header("Authorization", "Bearer " + jwt.generateToken(1L,"USER")))
            .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }
    @Test void expiredJwtAndMissingRoleAreRejected() throws Exception {
        var key = io.jsonwebtoken.security.Keys.hmacShaKeyFor(
                "TEST_ONLY_NOT_A_REAL_SECRET_012345678901234567890123456789".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        String expired = io.jsonwebtoken.Jwts.builder().subject("1").claim("role","USER")
                .expiration(new java.util.Date(1)).signWith(key).compact();
        mvc.perform(get("/api/cart").header("Authorization","Bearer " + expired))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_EXPIRED"));
        String noRole = io.jsonwebtoken.Jwts.builder().subject("1")
                .expiration(new java.util.Date(System.currentTimeMillis()+60000)).signWith(key).compact();
        mvc.perform(get("/api/cart").header("Authorization","Bearer " + noRole))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_INVALID"));
    }
    @Test void oldAdminJwtStillAuthorizesExistingEndpoint() throws Exception {
        mvc.perform(get("/api/orders").header("Authorization","Bearer " + jwt.generateToken(1L,"ADMIN")))
                .andExpect(status().isOk());
    }
    @Test void invalidJwtIsRejectedAndNeverEchoed() throws Exception {
        mvc.perform(get("/api/cart").header("Authorization", "Bearer DO_NOT_ECHO"))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_INVALID"))
            .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("DO_NOT_ECHO"))));
    }
    @Test void firebaseCanReloginDespiteStaleAppJwtAndKeepsOldContract() throws Exception {
        when(firebaseAuthService.loginWithFirebase("firebase-test"))
            .thenReturn(new AuthResponse("app-test", 7L, "Test", "user@example.test", "USER"));
        mvc.perform(post("/api/auth/firebase-login").header("Authorization", "Bearer stale")
                .contentType("application/json").content("{\"idToken\":\"firebase-test\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.token").value("app-test"))
            .andExpect(jsonPath("$.userId").value(7));
    }
    @Test void validationMalformedAndUnexpectedErrorsNeverLeakPayloads() throws Exception {
        mvc.perform(post("/api/auth/firebase-login").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.idToken").exists());
        mvc.perform(post("/api/auth/firebase-login").contentType("application/json").content("{bad"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        when(firebaseAuthService.loginWithFirebase("failing")).thenThrow(new RuntimeException("SECRET_DO_NOT_ECHO"));
        mvc.perform(post("/api/auth/firebase-login").contentType("application/json").content("{\"idToken\":\"failing\"}"))
            .andExpect(status().isInternalServerError()).andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
            .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("SECRET_DO_NOT_ECHO"))));
    }
    @Test void logoutIsProtectedButNotImplemented() throws Exception {
        mvc.perform(post("/api/auth/logout")).andExpect(status().isUnauthorized());
    }
    @Test void passwordEncoderIsOneWayAndDoesNotTrim() {
        String hash = encoder.encode(" abcdefg1 ");
        assertThat(hash).startsWith("{bcrypt}").isNotEqualTo(" abcdefg1 ");
        assertThat(encoder.matches(" abcdefg1 ", hash)).isTrue();
        assertThat(encoder.matches("abcdefg1", hash)).isFalse();
    }
}
