package com.minembroidery.shop.repository;

import com.google.firebase.FirebaseApp;
import com.google.firebase.ErrorCode;
import com.google.firebase.auth.AuthErrorCode;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.security.VerificationOtpCodec;
import com.minembroidery.shop.service.VerificationEmailSender;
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
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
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
    @MockitoBean VerificationEmailSender mail;
    @MockitoSpyBean VerificationOtpCodec otpCodec;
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
        if (!database.matches("(?:auth_mvp_test_[0-9]{8}_[a-f0-9]{6}|min_embroidery_auth_rehearsal_[0-9]{8}_[0-9]{6}_[a-f0-9]{6})")
                || !(host.equals("localhost") || host.equals("127.0.0.1"))
                || !port.matches("[0-9]{1,5}") || !username.matches("(?:auth25_[a-f0-9]{8}|authrh_[a-f0-9]{10})")) {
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

    @Test void migratedCopyStartsWithValidateAndKeepsThreeGoogleUsers() {
        assertThat(environment.getActiveProfiles()).contains("auth-mvp");
        assertThat(environment.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(environment.getProperty("local.server.port", Integer.class)).isPositive();
        var all = users.findAll();
        assertThat(all).hasSize(3);
        assertThat(all).extracting(User::getRole)
                .containsExactlyInAnyOrder(User.Role.ADMIN, User.Role.USER, User.Role.USER);
        for (User user : all) {
            assertThat(user.getAuthProvider()).isEqualTo(User.AuthProvider.GOOGLE);
            assertThat(user.getFirebaseUid()).isNotBlank();
            assertThat(user.getPasswordHash()).isNull();
            assertThat(user.getTokenVersion()).isZero();
            assertThat(user.getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
        }
    }

    @Test @Transactional void firebaseMockTransitionsAllCopiedUsersWithoutIdentityChanges() throws Exception {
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
        assertThat(users.count()).isEqualTo(3);
        for(String table:RELATED) assertThat(originalRelations.get(table).equals(jdbc.queryForList("select * from "+table+" order by id"))).isTrue();
    }

    @Test @Transactional void localAccountResetLogoutAndAdminDisableLifecycleWorksOnCopy() throws Exception {
        doReturn("012345", "654321").when(otpCodec).generate();
        String email="rehearsal-local@example.test";
        String oldPassword=" oldPassword1 ";
        String newPassword=" newPassword2 ";
        mvc.perform(post("/api/auth/register").contentType("application/json")
                .content(json.writeValueAsString(Map.of("fullName","Rehearsal Local","email",email,"password",oldPassword))))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/auth/verify-email").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"otp","012345"))))
                .andExpect(status().isOk());
        String first=login(email,oldPassword);
        mvc.perform(get("/api/users/me").header("Authorization","Bearer "+first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));
        mvc.perform(patch("/api/users/me").header("Authorization","Bearer "+first)
                .contentType("application/json").content("{\"fullName\":\"Rehearsal Updated\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("Rehearsal Updated"));

        mvc.perform(post("/api/auth/forgot-password").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email)))).andExpect(status().isAccepted());
        mvc.perform(post("/api/auth/reset-password").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"otp","654321","newPassword",newPassword))))
                .andExpect(status().isOk());
        rejected(first);
        mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"password",oldPassword))))
                .andExpect(status().isUnauthorized());
        String afterReset=login(email,newPassword);
        mvc.perform(post("/api/auth/logout").header("Authorization","Bearer "+afterReset))
                .andExpect(status().isNoContent());
        rejected(afterReset);

        User admin=users.findAll().stream().filter(u->u.getRole()==User.Role.ADMIN).findFirst().orElseThrow();
        String adminToken=googleToken(admin);
        String beforeDisable=login(email,newPassword);
        User local=users.findByEmail(email).orElseThrow();
        mvc.perform(put("/api/admin/customers/"+local.getId()+"/status")
                .header("Authorization","Bearer "+adminToken).contentType("application/json")
                .content("{\"status\":\"DISABLED\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("DISABLED"));
        rejected(beforeDisable);
        mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"password",newPassword))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
        mvc.perform(put("/api/admin/customers/"+local.getId()+"/status")
                .header("Authorization","Bearer "+adminToken).contentType("application/json")
                .content("{\"status\":\"ACTIVE\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACTIVE"));
        rejected(beforeDisable);
        String reactivated=login(email,newPassword);
        mvc.perform(get("/api/users/me").header("Authorization","Bearer "+reactivated))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));
    }

    @Test @Transactional void googleValidationFailuresAreStableAndNeverRelinkOnCopy() throws Exception {
        User existing=users.findAll().stream().filter(u->u.getRole()==User.Role.USER).findFirst().orElseThrow();
        FirebaseAuth firebase=mock(FirebaseAuth.class);
        try(var singleton=mockStatic(FirebaseAuth.class)) {
            singleton.when(FirebaseAuth::getInstance).thenReturn(firebase);
            FirebaseToken nonGoogle=identity(existing,"password",true,existing.getFirebaseUid(),existing.getEmail());
            when(firebase.verifyIdToken("non-google",true)).thenReturn(nonGoogle);
            googleFailure("non-google",403,"AUTH_PROVIDER_NOT_ALLOWED");

            FirebaseToken unverified=identity(existing,"google.com",false,existing.getFirebaseUid(),existing.getEmail());
            when(firebase.verifyIdToken("unverified",true)).thenReturn(unverified);
            googleFailure("unverified",403,"EMAIL_NOT_VERIFIED");

            FirebaseToken conflict=identity(existing,"google.com",true,"different-rehearsal-uid",existing.getEmail());
            when(firebase.verifyIdToken("conflict",true)).thenReturn(conflict);
            googleFailure("conflict",409,"ACCOUNT_EMAIL_CONFLICT");

            when(firebase.verifyIdToken("revoked",true)).thenThrow(new FirebaseAuthException(
                    ErrorCode.INVALID_ARGUMENT,"private detail",null,null,AuthErrorCode.REVOKED_ID_TOKEN));
            googleFailure("revoked",401,"FIREBASE_TOKEN_INVALID");

            existing.setStatus(User.UserStatus.DISABLED);users.saveAndFlush(existing);
            FirebaseToken disabled=identity(existing,"google.com",true,existing.getFirebaseUid(),existing.getEmail());
            when(firebase.verifyIdToken("disabled",true)).thenReturn(disabled);
            googleFailure("disabled",403,"ACCOUNT_DISABLED");
            assertThat(users.count()).isEqualTo(3);
        }
    }

    private String login(String email,String password) throws Exception {
        String body=mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"password",password))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("accessToken").asText();
    }
    private void rejected(String token) throws Exception {
        mvc.perform(get("/api/users/me").header("Authorization","Bearer "+token))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_INVALID"));
    }
    private String googleToken(User user) throws Exception {
        FirebaseAuth firebase=mock(FirebaseAuth.class);FirebaseToken decoded=mock(FirebaseToken.class);
        when(decoded.getUid()).thenReturn(user.getFirebaseUid());when(decoded.getEmail()).thenReturn(user.getEmail());
        when(decoded.isEmailVerified()).thenReturn(true);
        when(decoded.getClaims()).thenReturn(Map.of("firebase",Map.of("sign_in_provider","google.com")));
        when(firebase.verifyIdToken("rehearsal-admin-token",true)).thenReturn(decoded);
        try(var singleton=mockStatic(FirebaseAuth.class)) {
            singleton.when(FirebaseAuth::getInstance).thenReturn(firebase);
            String body=mvc.perform(post("/api/auth/firebase-login").contentType("application/json")
                    .content("{\"idToken\":\"rehearsal-admin-token\"}"))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            return json.readTree(body).get("accessToken").asText();
        }
    }
    private FirebaseToken identity(User user,String provider,boolean verified,String uid,String email) {
        FirebaseToken token=mock(FirebaseToken.class);when(token.getUid()).thenReturn(uid);
        when(token.getEmail()).thenReturn(email);when(token.isEmailVerified()).thenReturn(verified);
        when(token.getClaims()).thenReturn(Map.of("firebase",Map.of("sign_in_provider",provider)));
        return token;
    }
    private void googleFailure(String idToken,int httpStatus,String code) throws Exception {
        mvc.perform(post("/api/auth/firebase-login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("idToken",idToken))))
                .andExpect(status().is(httpStatus)).andExpect(jsonPath("$.code").value(code));
    }
}
