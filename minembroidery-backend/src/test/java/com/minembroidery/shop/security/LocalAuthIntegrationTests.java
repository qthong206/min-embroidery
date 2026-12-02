package com.minembroidery.shop.security;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.service.LocalAuthService;
import com.minembroidery.shop.service.CartService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.*;
import org.springframework.boot.test.system.*;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.SecretKey;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:login-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint.NONE)
@Import(LocalAuthIntegrationTests.TimeConfig.class)
@ExtendWith(OutputCaptureExtension.class)
class LocalAuthIntegrationTests {
    private static final String SECRET = "TEST_ONLY_NOT_A_REAL_SECRET_012345678901234567890123456789";
    private static final String PASSWORD = " password1 ";
    private static final Instant NOW = Instant.parse("2031-01-01T00:00:00Z");
    private static final SecretKey KEY = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
    @TestConfiguration static class TimeConfig {
        @Bean @Primary Clock loginClock() { return Clock.fixed(NOW, ZoneOffset.UTC); }
    }
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean CartService cart;
    @MockitoBean com.minembroidery.shop.service.VerificationEmailSender mail;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwords;
    @Autowired MvpJwtService jwt;
    @Autowired JwtUtil legacy;
    @Autowired LocalAuthService auth;
    @Autowired ObjectMapper json;
    private User user;
    private String ip;

    @BeforeEach void setup() {
        testOtps.deleteAll();
        users.deleteAll();
        ip = UUID.randomUUID().toString();
        user = new User();
        user.setFullName("Login Test");
        user.setEmail(UUID.randomUUID()+"@example.test");
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setPasswordHash(passwords.encode(PASSWORD));
        user = users.saveAndFlush(user);
    }
    private ResultActions login(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").with(r -> { r.setRemoteAddr(ip); return r; })
                .header("Authorization", "Bearer stale")
                .contentType("application/json").content(json.writeValueAsString(Map.of("email",email,"password",password))));
    }
    private String loginToken() throws Exception {
        String body = login(user.getEmail(), PASSWORD).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("accessToken").asText();
    }
    private ResultActions request(String token, String path) throws Exception {
        return mvc.perform(get(path).header("Authorization", "Bearer " + token));
    }
    private ResultActions logout(String token) throws Exception {
        return mvc.perform(post("/api/auth/logout").header("Authorization", "Bearer " + token));
    }
    private JwtBuilder builder() {
        return Jwts.builder().subject(user.getId().toString()).issuer("minembroidery-api")
                .audience().add("minembroidery-client").and().claim("tokenVersion",0)
                .issuedAt(Date.from(NOW)).expiration(Date.from(NOW.plusSeconds(3600)));
    }
    private String signed(JwtBuilder builder) { return builder.signWith(KEY).compact(); }
    private Claims claims(String token) {
        return Jwts.parser().verifyWith(KEY).clock(() -> Date.from(NOW)).build().parseSignedClaims(token).getPayload();
    }
    private void invalid(String token) throws Exception {
        request(token,"/api/orders/my").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.fieldErrors").isMap());
    }
    private void save() { user = users.saveAndFlush(user); }

    @Test void loginNormalizesWithoutTrimmingPasswordAndHasSafeContract(CapturedOutput output) throws Exception {
        String body = login(" "+user.getEmail().toUpperCase(Locale.ROOT)+" ",PASSWORD)
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.tokenType").value("Bearer")).andExpect(jsonPath("$.expiresIn").value(3600))
                .andExpect(jsonPath("$.user.id").value(user.getId())).andExpect(jsonPath("$.user.role").value("USER"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("passwordHash","firebaseUid","tokenVersion","otp",PASSWORD,user.getPasswordHash());
        String token = json.readTree(body).get("accessToken").asText();
        assertThat(output.getAll()).doesNotContain(token,PASSWORD,user.getPasswordHash(),SECRET);
        Claims c = claims(token);
        assertThat(c.getSubject()).isEqualTo(user.getId().toString());
        assertThat(c.get("tokenVersion",Long.class)).isZero();
        assertThat(c.getIssuer()).isEqualTo("minembroidery-api");
        assertThat(c.getAudience()).containsExactly("minembroidery-client");
        assertThat(c.getIssuedAt().toInstant()).isEqualTo(NOW);
        assertThat(c.getExpiration().toInstant()).isEqualTo(NOW.plusSeconds(3600));
        assertThat(c).doesNotContainKeys("role","passwordHash","email","firebaseUid");
        login(user.getEmail(),PASSWORD.trim()).andExpect(status().isUnauthorized());
    }
    @Test void wrongMissingGoogleAndLocalWithoutPasswordHaveSameError() throws Exception {
        String first = login(user.getEmail(),"wrong123").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn().getResponse().getContentAsString();
        assertThat(login("missing@example.test","wrong123").andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString()).isEqualTo(first);
        user.setAuthProvider(User.AuthProvider.GOOGLE);user.setPasswordHash(null);save();
        assertThat(login(user.getEmail(),PASSWORD).andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString()).isEqualTo(first);
        user.setAuthProvider(User.AuthProvider.LOCAL);save();
        login(user.getEmail(),PASSWORD).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }
    @Test void accountStateOnlyRevealedAfterCorrectPassword() throws Exception {
        user.setStatus(User.UserStatus.PENDING_VERIFICATION);save();
        login(user.getEmail(),"wrong123").andExpect(status().isUnauthorized());
        login(user.getEmail(),PASSWORD).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        user.setStatus(User.UserStatus.DISABLED);save();
        login(user.getEmail(),"wrong123").andExpect(status().isUnauthorized());
        login(user.getEmail(),PASSWORD).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
    }
    @Test void loginValidationAndBoundedAttempts() throws Exception {
        mvc.perform(post("/api/auth/login").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",user.getEmail(),"password",PASSWORD,"role","ADMIN"))))
                .andExpect(status().isBadRequest());
        login(user.getEmail(),"é".repeat(37)).andExpect(status().isUnauthorized());
        for(int i=0;i<9;i++) login(user.getEmail(),"wrong123").andExpect(status().isUnauthorized());
        login(user.getEmail(),PASSWORD).andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
    }
    @Test void wrongSignatureRejected() throws Exception {
        invalid(builder().signWith(Keys.hmacShaKeyFor("DIFFERENT_TEST_KEY_0123456789012345678901234567890123456789".getBytes(StandardCharsets.UTF_8))).compact());
    }
    @Test void expiredTokenRejectedIncludingLogout() throws Exception {
        String token=signed(builder().issuedAt(Date.from(NOW.minusSeconds(100))).expiration(Date.from(NOW.minusSeconds(1))));
        invalid(signed(builder().expiration(Date.from(NOW))));
        request(token,"/api/orders/my").andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_EXPIRED"));
        logout(token).andExpect(status().isUnauthorized());
        assertThat(users.findById(user.getId()).orElseThrow().getTokenVersion()).isZero();
    }
    @Test void wrongOrMissingIssuerAndAudienceRejected() throws Exception {
        invalid(signed(builder().issuer("wrong")));
        invalid(signed(builder().issuer(null)));
        invalid(signed(builder().audience().clear().add("wrong").and()));
        invalid(signed(builder().audience().clear().and()));
    }
    @Test void malformedAndMissingSubjectsRejected() throws Exception {
        for(String sub:List.of("abc","0","-1","01","9223372036854775808")) invalid(signed(builder().subject(sub)));
        invalid(signed(builder().subject(null)));
    }
    @Test void missingOrInvalidVersionAndTimesRejected() throws Exception {
        invalid(signed(builder().claim("tokenVersion",null)));
        invalid(signed(builder().claim("tokenVersion","0")));
        invalid(signed(builder().claim("tokenVersion",0.5)));
        invalid(signed(builder().claim("tokenVersion",-1)));
        invalid(signed(builder().issuedAt(null)));
        invalid(signed(builder().expiration(null)));
        invalid(signed(builder().issuedAt(Date.from(NOW.plusSeconds(10)))));
        invalid(legacy.generateToken(user.getId(),"ADMIN"));
    }
    @Test void deletedUserAndMismatchedVersionRejected() throws Exception {
        String token=loginToken();
        user.setTokenVersion(1L);save();invalid(token);
        users.deleteById(user.getId());invalid(token);
    }
    @Test void accountDisabledOrPendingAfterIssuanceIsRejected() throws Exception {
        String token=loginToken();
        user.setStatus(User.UserStatus.DISABLED);save();
        request(token,"/api/orders/my").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
        logout(token).andExpect(status().isForbidden());
        user.setStatus(User.UserStatus.PENDING_VERIFICATION);save();
        request(token,"/api/orders/my").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
    }
    @Test void currentDatabaseRoleWinsOverAnyTokenRole() throws Exception {
        String token=signed(builder().claim("role","ADMIN"));
        request(token,"/api/orders").andExpect(status().isForbidden());
        user.setRole(User.Role.ADMIN);save();
        request(token,"/api/orders").andExpect(status().isOk());
        user.setRole(User.Role.USER);save();
        request(token,"/api/orders").andExpect(status().isForbidden());
    }
    @Test void realAdminLoginAuthorizesAdminEndpoint() throws Exception {
        user.setRole(User.Role.ADMIN);save();
        request(loginToken(),"/api/orders").andExpect(status().isOk());
    }
    @Test void logoutRevokesAllTokensAndReloginUsesNewVersion() throws Exception {
        String first=loginToken();
        String second=signed(builder().id(UUID.randomUUID().toString()));
        request(first,"/api/orders/my").andExpect(status().isOk());
        request(second,"/api/orders/my").andExpect(status().isOk());
        logout(first).andExpect(status().isNoContent()).andExpect(content().string(""));
        User after=users.findById(user.getId()).orElseThrow();
        assertThat(after.getTokenVersion()).isEqualTo(1);
        assertThat(after.getRole()).isEqualTo(user.getRole());assertThat(after.getStatus()).isEqualTo(user.getStatus());
        assertThat(after.getEmail()).isEqualTo(user.getEmail());assertThat(after.getFirebaseUid()).isEqualTo(user.getFirebaseUid());
        assertThat(after.getAuthProvider()).isEqualTo(user.getAuthProvider());assertThat(after.getPasswordHash()).isEqualTo(user.getPasswordHash());
        invalid(first);invalid(second);logout(first).andExpect(status().isUnauthorized());
        String next=loginToken();assertThat(claims(next).get("tokenVersion",Long.class)).isEqualTo(1);
        request(next,"/api/orders/my").andExpect(status().isOk());
    }
    @Test void anonymousLogoutAndLegacyTokenCannotRevoke() throws Exception {
        mvc.perform(post("/api/auth/logout")).andExpect(status().isUnauthorized());
        logout(legacy.generateToken(user.getId(),"USER")).andExpect(status().isUnauthorized());
        assertThat(users.findById(user.getId()).orElseThrow().getTokenVersion()).isZero();
    }
    @Test void concurrentAuthenticatedLogoutIncrementsNeverOverwrite() throws Exception {
        // Both requests can pass authentication before either commits its atomic update.
        String token=loginToken();
        Long id=(Long)jwt.authenticate(token).getPrincipal();
        var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            var a=pool.submit(()->{start.await();auth.logout(id);return true;});
            var b=pool.submit(()->{start.await();auth.logout(id);return true;});
            start.countDown();assertThat(a.get(10,TimeUnit.SECONDS)).isTrue();assertThat(b.get(10,TimeUnit.SECONDS)).isTrue();
        } finally { pool.shutdownNow(); }
        assertThat(users.findById(id).orElseThrow().getTokenVersion()).isEqualTo(2);
        invalid(token);
    }
    @Test void concurrentHttpLogoutIsEitherRevokedOrAtomicallyIncrements() throws Exception {
        String token=loginToken();var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            Callable<Integer> task=()->{start.await();return logout(token).andReturn().getResponse().getStatus();};
            var a=pool.submit(task);var b=pool.submit(task);start.countDown();
            var statuses=List.of(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS));
            assertThat(statuses).contains(204).allMatch(s->s==204||s==401);
            assertThat(users.findById(user.getId()).orElseThrow().getTokenVersion())
                    .isEqualTo(statuses.stream().filter(s->s==204).count());
        } finally {pool.shutdownNow();}
        invalid(token);
    }
    @Test void businessEndpointsKeepLongPrincipalAndAuthentication() throws Exception {
        String token=loginToken();
        when(cart.getMyCart(user.getId())).thenReturn(null);
        for(String path:List.of("/api/cart","/api/orders/my","/api/addresses")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            request(token,path).andExpect(status().isOk());
        }
        verify(cart).getMyCart(user.getId());
    }
    @Test void registerVerifyThenLocalLoginWorksWithoutIssuingEarlyJwt() throws Exception {
        String email = "new-" + UUID.randomUUID() + "@example.test";
        mvc.perform(post("/api/auth/register").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"password",PASSWORD,"fullName","New Local"))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.accessToken").doesNotExist());
        login(email,PASSWORD).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        var otp=org.mockito.ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq(email),otp.capture(),eq(com.minembroidery.shop.entity.OtpToken.OtpPurpose.VERIFY_EMAIL),eq("New Local"));
        mvc.perform(post("/api/auth/verify-email").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email",email,"otp",otp.getValue()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.accessToken").doesNotExist());
        login(email,PASSWORD).andExpect(status().isOk()).andExpect(jsonPath("$.accessToken").isString());
        // This test owns its OTP row; remove it before other isolated user fixtures are reset.
        testOtps.deleteAll();
    }
    @Autowired com.minembroidery.shop.repository.OtpTokenRepository testOtps;

    @Test void configurableTtlAndInvalidConfig() {
        MvpJwtService shortLived=new MvpJwtService(SECRET,"issuer","audience",120,Clock.fixed(NOW,ZoneOffset.UTC),users);
        Claims c=claims(shortLived.issue(user));
        assertThat(c.getExpiration().toInstant()).isEqualTo(NOW.plusSeconds(120));
        assertThat(shortLived.getTtlSeconds()).isEqualTo(120);
        assertThatThrownBy(()->new MvpJwtService(SECRET,"issuer","audience",0,Clock.systemUTC(),users)).isInstanceOf(IllegalArgumentException.class);
    }
}
