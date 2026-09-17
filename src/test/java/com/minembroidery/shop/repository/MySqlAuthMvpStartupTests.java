package com.minembroidery.shop.repository;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import com.minembroidery.shop.entity.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Opt-in read-only startup rehearsal, never points at the application's normal database. */
@EnabledIfEnvironmentVariable(named = "AUTH_MVP_MYSQL_REHEARSAL", matches = "true")
@ActiveProfiles("auth-mvp")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class MySqlAuthMvpStartupTests {
    @MockitoBean FirebaseApp firebaseApp;
    @Autowired UserRepository users;
    @Autowired Environment environment;
    @Autowired MockMvc mvc;

    @DynamicPropertySource
    static void testDatabase(DynamicPropertyRegistry registry) throws Exception {
        Properties config = new Properties();
        try (var input = Files.newInputStream(Path.of("config/step25-test.properties"))) {
            config.load(input);
        }
        String database = config.getProperty("database", "");
        String host = config.getProperty("host", "");
        String port = config.getProperty("port", "");
        String username = config.getProperty("username", "");
        if (!database.matches("auth_mvp_test_[0-9]{8}_[a-f0-9]{6}")
                || !(host.equals("localhost") || host.equals("127.0.0.1"))
                || !port.matches("[0-9]{1,5}") || !username.matches("auth25_[a-f0-9]{8}")) {
            throw new IllegalStateException("Refusing a non-rehearsal database/account");
        }
        registry.add("spring.datasource.url", () -> "jdbc:mysql://" + host + ":" + port + "/" + database);
        registry.add("spring.datasource.username", () -> username);
        registry.add("spring.datasource.password", () -> config.getProperty("password"));
        registry.add("spring.datasource.driver-class-name", () -> "com.mysql.cj.jdbc.Driver");
        registry.add("spring.datasource.hikari.read-only", () -> "true");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.jpa.mapping-resources", () -> "");
        registry.add("logging.level.org.springframework.boot.web.embedded.tomcat", () -> "INFO");
    }

    @Test void migratedCopyStartsWithValidateAndKeepsBothGoogleUsers() {
        assertThat(environment.getActiveProfiles()).contains("auth-mvp");
        assertThat(environment.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(environment.getProperty("local.server.port", Integer.class)).isPositive();
        var all = users.findAll();
        assertThat(all).hasSize(2);
        assertThat(all).extracting(User::getRole).containsExactlyInAnyOrder(User.Role.ADMIN, User.Role.USER);
        for (User user : all) {
            assertThat(user.getAuthProvider()).isEqualTo(User.AuthProvider.GOOGLE);
            assertThat(user.getFirebaseUid()).isNotBlank();
            assertThat(user.getPasswordHash()).isNull();
            assertThat(user.getTokenVersion()).isZero();
            assertThat(user.getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
        }
    }

    @Test void firebaseMockLogsInExistingCopiedAdminWithoutIdentityChanges() throws Exception {
        User admin = users.findAll().stream().filter(u -> u.getRole() == User.Role.ADMIN).findFirst().orElseThrow();
        FirebaseAuth firebase = mock(FirebaseAuth.class);
        FirebaseToken decoded = mock(FirebaseToken.class);
        when(decoded.getUid()).thenReturn(admin.getFirebaseUid());
        when(decoded.getClaims()).thenReturn(Map.of());
        when(decoded.getEmail()).thenReturn(admin.getEmail());
        when(firebase.verifyIdToken("rehearsal-mock-token")).thenReturn(decoded);
        try (var singleton = mockStatic(FirebaseAuth.class)) {
            singleton.when(FirebaseAuth::getInstance).thenReturn(firebase);
            mvc.perform(post("/api/auth/firebase-login").contentType("application/json")
                    .content("{\"idToken\":\"rehearsal-mock-token\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.userId").value(admin.getId()))
                    .andExpect(jsonPath("$.role").value("ADMIN")).andExpect(jsonPath("$.token").isString());
        }
        User after = users.findById(admin.getId()).orElseThrow();
        assertThat(after.getFirebaseUid()).isEqualTo(admin.getFirebaseUid());
        assertThat(after.getRole()).isEqualTo(admin.getRole());
        assertThat(after.getTokenVersion()).isZero();
        assertThat(users.count()).isEqualTo(2);
    }
}
