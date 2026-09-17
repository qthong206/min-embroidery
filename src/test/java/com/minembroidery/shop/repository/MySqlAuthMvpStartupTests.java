package com.minembroidery.shop.repository;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import com.minembroidery.shop.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.context.transaction.BeforeTransaction;
import org.springframework.test.context.transaction.AfterTransaction;
import org.springframework.jdbc.core.JdbcTemplate;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.LinkedHashMap;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Opt-in test-copy rehearsal. Activation runs in a rollback transaction, never on the normal DB. */
@EnabledIfEnvironmentVariable(named = "AUTH_MVP_MYSQL_REHEARSAL", matches = "true")
@ActiveProfiles("auth-mvp")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc(print=org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint.NONE)
class MySqlAuthMvpStartupTests {
    @MockitoBean FirebaseApp firebaseApp;
    @Autowired UserRepository users;
    @Autowired Environment environment;
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager em;
    @Autowired tools.jackson.databind.ObjectMapper json;
    private List<Map<String,Object>> originalUsers;
    private Map<String,List<Map<String,Object>>> originalRelations;
    private static final List<String> RELATED=List.of("orders","addresses","carts","reviews","chat_messages","chatbot_conversations","user_behavior_logs");
    @BeforeTransaction void snapshotCopy() {
        originalUsers=jdbc.queryForList("select * from users order by id");
        originalRelations=new LinkedHashMap<>();
        for(String table:RELATED) originalRelations.put(table,jdbc.queryForList("select * from "+table+" order by id"));
    }
    @AfterTransaction void rollbackPreservesCopy() {
        // Boolean assertions avoid dumping personal data on failure.
        assertThat(originalUsers.equals(jdbc.queryForList("select * from users order by id"))).isTrue();
        for(String table:RELATED) assertThat(originalRelations.get(table).equals(jdbc.queryForList("select * from "+table+" order by id"))).isTrue();
    }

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
        registry.add("spring.datasource.hikari.read-only", () -> "false"); // Only guarded test-copy, activation test rolls back.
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

    @Test @Transactional void firebaseMockTransitionsBothCopiedUsersWithoutIdentityChanges() throws Exception {
        var original=users.findAll();
        FirebaseAuth firebase=mock(FirebaseAuth.class);
        try(var singleton=mockStatic(FirebaseAuth.class)) {
            singleton.when(FirebaseAuth::getInstance).thenReturn(firebase);
            for(User user:original) {
                Long id=user.getId();String uid=user.getFirebaseUid();User.Role role=user.getRole();
                FirebaseToken decoded=mock(FirebaseToken.class);
                when(decoded.getUid()).thenReturn(uid);when(decoded.getEmail()).thenReturn(user.getEmail());
                when(decoded.isEmailVerified()).thenReturn(true);
                when(decoded.getClaims()).thenReturn(Map.of("firebase",Map.of("sign_in_provider","google.com")));
                when(firebase.verifyIdToken("rehearsal-mock-token",true)).thenReturn(decoded);
                String body=mvc.perform(post("/api/auth/firebase-login").contentType("application/json")
                        .content("{\"idToken\":\"rehearsal-mock-token\"}"))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.user.id").value(id))
                        .andExpect(jsonPath("$.user.role").value(role.name())).andExpect(jsonPath("$.accessToken").isString())
                        .andExpect(jsonPath("$.token").doesNotExist()).andReturn().getResponse().getContentAsString();
                String token=json.readTree(body).get("accessToken").asText();
                mvc.perform(get("/api/orders").header("Authorization","Bearer "+token))
                        .andExpect(status().is(role==User.Role.ADMIN?200:403));
                mvc.perform(get("/api/users/me").header("Authorization","Bearer "+token))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
                mvc.perform(patch("/api/users/me").header("Authorization","Bearer "+token)
                        .contentType("application/json").content("{\"fullName\":\"Profile rehearsal\"}"))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("Profile rehearsal"));
                mvc.perform(patch("/api/users/me").header("Authorization","Bearer "+token)
                        .contentType("application/json").content("{\"phone\":null}"))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("Profile rehearsal"));
                mvc.perform(get("/api/users/me").header("Authorization","Bearer "+token)).andExpect(status().isOk());
                em.flush();em.clear();User after=users.findById(id).orElseThrow();
                assertThat(after.getId().equals(id) && after.getFirebaseUid().equals(uid) && after.getRole()==role).isTrue();
                assertThat(after.getStatus()).isEqualTo(User.UserStatus.ACTIVE);
                assertThat(after.getEmailVerifiedAt()).isNotNull();assertThat(after.getPasswordHash()).isNull();
                assertThat(after.getTokenVersion()).isZero();
            }
        }
        assertThat(users.count()).isEqualTo(2);
        for(String table:RELATED) assertThat(originalRelations.get(table).equals(jdbc.queryForList("select * from "+table+" order by id"))).isTrue();
    }
}
