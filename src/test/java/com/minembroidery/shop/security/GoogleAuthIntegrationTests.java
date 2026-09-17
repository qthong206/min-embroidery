package com.minembroidery.shop.security;

import com.google.firebase.FirebaseApp;
import com.google.firebase.ErrorCode;
import com.google.firebase.auth.*;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.service.CartService;
import com.minembroidery.shop.service.GoogleAuthService;
import com.minembroidery.shop.service.FirebaseAuthService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.MockedStatic;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.*;
import org.springframework.boot.test.system.*;
import org.springframework.boot.webmvc.test.autoconfigure.*;
import org.springframework.context.annotation.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:google-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("auth-mvp") @AutoConfigureMockMvc(print=MockMvcPrint.NONE)
@Import(GoogleAuthIntegrationTests.TimeConfig.class)
@ExtendWith(OutputCaptureExtension.class)
class GoogleAuthIntegrationTests {
    static final Instant NOW=Instant.parse("2033-01-01T00:00:00Z");
    static final String ID_TOKEN="FAKE_FIREBASE_TOKEN_DO_NOT_LOG";
    @TestConfiguration static class TimeConfig {
        @Bean @Primary Clock googleClock(){return Clock.fixed(NOW,ZoneOffset.UTC);}
    }
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean CartService carts;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired GoogleAuthService google;
    @Autowired ObjectMapper json;
    @Autowired org.springframework.context.ApplicationContext context;
    private FirebaseAuth firebase;
    private FirebaseToken identity;
    private MockedStatic<FirebaseAuth> singleton;
    private String uid,email,ip;
    @BeforeEach void setup() throws Exception {
        users.deleteAll();uid="uid-"+UUID.randomUUID();email=UUID.randomUUID()+"@example.test";ip=UUID.randomUUID().toString();
        firebase=mock(FirebaseAuth.class);identity=mock(FirebaseToken.class);
        when(identity.getUid()).thenReturn(uid);when(identity.getEmail()).thenReturn(email);
        when(identity.getName()).thenReturn("Google Name");when(identity.getPicture()).thenReturn("https://example.test/avatar.png");
        when(identity.isEmailVerified()).thenReturn(true);
        when(identity.getClaims()).thenReturn(Map.of("firebase",Map.of("sign_in_provider","google.com"),"role","ADMIN"));
        when(firebase.verifyIdToken(ID_TOKEN,true)).thenReturn(identity);
        singleton=mockStatic(FirebaseAuth.class);singleton.when(FirebaseAuth::getInstance).thenReturn(firebase);
    }
    @AfterEach void teardown(){singleton.close();}
    private User legacy(User.Role role) {
        User u=new User();u.setFullName("Keep Existing Name");u.setEmail(email);u.setFirebaseUid(uid);
        u.setRole(role);u.setAuthProvider(User.AuthProvider.GOOGLE);u.setStatus(User.UserStatus.PENDING_VERIFICATION);
        return users.saveAndFlush(u);
    }
    private ResultActions login() throws Exception {
        return mvc.perform(post("/api/auth/firebase-login").with(r->{r.setRemoteAddr(ip);return r;})
                .header("Authorization","Bearer stale").contentType("application/json")
                .content(json.writeValueAsString(Map.of("idToken",ID_TOKEN))));
    }
    private String token() throws Exception {
        return json.readTree(login().andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asText();
    }
    private ResultActions protectedGet(String token,String path) throws Exception {
        return mvc.perform(get(path).header("Authorization","Bearer "+token));
    }
    private long version(String token) {
        var key=Keys.hmacShaKeyFor("TEST_ONLY_NOT_A_REAL_SECRET_012345678901234567890123456789".getBytes(StandardCharsets.UTF_8));
        return Jwts.parser().verifyWith(key).clock(()->Date.from(NOW)).build().parseSignedClaims(token).getPayload().get("tokenVersion",Long.class);
    }
    @Test void legacyAdminKeepsIdentityAndReceivesMvpAdminAccess(CapturedOutput output) throws Exception {
        User before=legacy(User.Role.ADMIN);
        String response=login().andExpect(status().isOk()).andExpect(jsonPath("$.user.id").value(before.getId()))
                .andExpect(jsonPath("$.user.role").value("ADMIN")).andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(3600)).andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsString();
        String token=json.readTree(response).get("accessToken").asText();
        User after=users.findById(before.getId()).orElseThrow();
        assertThat(after.getFirebaseUid()).isEqualTo(uid);assertThat(after.getRole()).isEqualTo(User.Role.ADMIN);
        assertThat(after.getStatus()).isEqualTo(User.UserStatus.ACTIVE);assertThat(after.getEmailVerifiedAt()).isEqualTo(LocalDateTime.ofInstant(NOW,ZoneOffset.UTC));
        assertThat(after.getFullName()).isEqualTo(before.getFullName());assertThat(after.getPasswordHash()).isNull();
        assertThat(after.getTokenVersion()).isZero();assertThat(version(token)).isZero();assertThat(users.count()).isEqualTo(1);
        protectedGet(token,"/api/orders").andExpect(status().isOk());
        assertThat(response).doesNotContain("firebaseUid","passwordHash","tokenVersion",ID_TOKEN);
        assertThat(output.getAll()).doesNotContain(token,ID_TOKEN);
        verify(firebase).verifyIdToken(ID_TOKEN,true);verify(firebase,never()).verifyIdToken(anyString());
        assertThat(context.getBeansOfType(FirebaseAuthService.class)).isEmpty();
    }
    @Test void legacyUserKeepsIdentityAndUsesBusinessEndpointsButNotAdmin() throws Exception {
        User before=legacy(User.Role.USER);String token=token();
        User after=users.findById(before.getId()).orElseThrow();
        assertThat(after.getId()).isEqualTo(before.getId());assertThat(after.getFirebaseUid()).isEqualTo(uid);
        assertThat(after.getRole()).isEqualTo(User.Role.USER);assertThat(after.getStatus()).isEqualTo(User.UserStatus.ACTIVE);
        for(String path:List.of("/api/cart","/api/addresses","/api/orders/my")) protectedGet(token,path).andExpect(status().isOk());
        verify(carts).getMyCart(before.getId());protectedGet(token,"/api/orders").andExpect(status().isForbidden());
    }
    @Test void newUserIsGoogleActiveWithNormalizedEmailAndNoPassword() throws Exception {
        when(identity.getEmail()).thenReturn(" "+email.toUpperCase(Locale.ROOT)+" ");token();
        User u=users.findByFirebaseUid(uid).orElseThrow();
        assertThat(u.getEmail()).isEqualTo(email);assertThat(u.getRole()).isEqualTo(User.Role.USER);
        assertThat(u.getAuthProvider()).isEqualTo(User.AuthProvider.GOOGLE);assertThat(u.getStatus()).isEqualTo(User.UserStatus.ACTIVE);
        assertThat(u.getEmailVerifiedAt()).isNotNull();assertThat(u.getTokenVersion()).isZero();assertThat(u.getPasswordHash()).isNull();
        assertThat(u.getFullName()).isEqualTo("Google Name");assertThat(u.getAvatar()).isEqualTo("https://example.test/avatar.png");
    }
    @Test void activeUserKeepsVerificationTimePasswordAndProfile() throws Exception {
        User u=legacy(User.Role.USER);u.setStatus(User.UserStatus.ACTIVE);u.setEmailVerifiedAt(LocalDateTime.ofInstant(NOW.minusSeconds(500),ZoneOffset.UTC));
        u.setPasswordHash("PRESERVE_EXISTING_HASH");users.saveAndFlush(u);
        when(identity.getEmail()).thenReturn(" "+email.toUpperCase(Locale.ROOT)+" ");token();
        User after=users.findById(u.getId()).orElseThrow();
        assertThat(after.getPasswordHash()).isEqualTo(u.getPasswordHash());assertThat(after.getEmailVerifiedAt()).isEqualTo(u.getEmailVerifiedAt());
        assertThat(after.getFullName()).isEqualTo(u.getFullName());assertThat(after.getAvatar()).isEqualTo(u.getAvatar());
    }
    @Test void disabledUserIsNeverReactivated() throws Exception {
        User u=legacy(User.Role.ADMIN);u.setStatus(User.UserStatus.DISABLED);users.saveAndFlush(u);
        login().andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
        User after=users.findById(u.getId()).orElseThrow();assertThat(after.getStatus()).isEqualTo(User.UserStatus.DISABLED);
        assertThat(after.getEmailVerifiedAt()).isNull();assertThat(after.getRole()).isEqualTo(User.Role.ADMIN);
    }
    @Test void localEmailConflictDoesNotLinkOrModifyExistingUser() throws Exception {
        User u=legacy(User.Role.USER);u.setFirebaseUid(null);u.setAuthProvider(User.AuthProvider.LOCAL);u.setPasswordHash("KEEP_LOCAL_HASH");users.saveAndFlush(u);
        login().andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACCOUNT_EMAIL_CONFLICT"));
        User after=users.findById(u.getId()).orElseThrow();assertThat(after.getFirebaseUid()).isNull();
        assertThat(after.getAuthProvider()).isEqualTo(User.AuthProvider.LOCAL);assertThat(after.getPasswordHash()).isEqualTo("KEEP_LOCAL_HASH");
        assertThat(after.getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);assertThat(users.count()).isEqualTo(1);
    }
    @Test void differentGoogleUidSameEmailDoesNotMerge() throws Exception {
        User u=legacy(User.Role.ADMIN);when(identity.getUid()).thenReturn("different-google-uid");
        login().andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACCOUNT_EMAIL_CONFLICT"));
        User after=users.findById(u.getId()).orElseThrow();assertThat(after.getFirebaseUid()).isEqualTo(uid);
        assertThat(after.getRole()).isEqualTo(User.Role.ADMIN);assertThat(after.getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
        assertThat(users.count()).isEqualTo(1);
    }
    @Test void existingUidChangedOrMissingDbEmailRequiresReview() throws Exception {
        User u=legacy(User.Role.USER);when(identity.getEmail()).thenReturn("changed@example.test");
        login().andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACCOUNT_IDENTITY_REVIEW_REQUIRED"));
        assertThat(users.findById(u.getId()).orElseThrow().getEmail()).isEqualTo(email);
        when(identity.getEmail()).thenReturn(email);u.setEmail(null);users.saveAndFlush(u);
        login().andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACCOUNT_IDENTITY_REVIEW_REQUIRED"));
        assertThat(users.findById(u.getId()).orElseThrow().getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
    }
    @Test void uidAttachedToLocalOrPhoneCannotBecomeGoogle() throws Exception {
        User u=legacy(User.Role.USER);
        for(User.AuthProvider provider:List.of(User.AuthProvider.LOCAL,User.AuthProvider.PHONE)) {
            u.setAuthProvider(provider);users.saveAndFlush(u);
            login().andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACCOUNT_IDENTITY_REVIEW_REQUIRED"));
            assertThat(users.findById(u.getId()).orElseThrow().getAuthProvider()).isEqualTo(provider);
        }
    }
    @Test void invalidExpiredAndRevokedFirebaseTokensRejectedWithoutLeaks(CapturedOutput output) throws Exception {
        for(AuthErrorCode error:List.of(AuthErrorCode.INVALID_ID_TOKEN,AuthErrorCode.EXPIRED_ID_TOKEN,AuthErrorCode.REVOKED_ID_TOKEN)) {
            doThrow(new FirebaseAuthException(ErrorCode.INVALID_ARGUMENT,"PRIVATE_PROVIDER_DETAIL",null,null,error)).when(firebase).verifyIdToken(ID_TOKEN,true);
            String response=login().andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("FIREBASE_TOKEN_INVALID"))
                    .andReturn().getResponse().getContentAsString();
            assertThat(response).doesNotContain(ID_TOKEN,"PRIVATE_PROVIDER_DETAIL");
        }
        assertThat(users.count()).isZero();assertThat(output.getAll()).doesNotContain(ID_TOKEN,"PRIVATE_PROVIDER_DETAIL");
    }
    @Test void firebaseDisabledUserRejected() throws Exception {
        when(firebase.verifyIdToken(ID_TOKEN,true)).thenThrow(new FirebaseAuthException(ErrorCode.PERMISSION_DENIED,"PRIVATE",null,null,AuthErrorCode.USER_DISABLED));
        login().andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));assertThat(users.count()).isZero();
    }
    @Test void nonGoogleOrMissingProviderRejected() throws Exception {
        for(String provider:List.of("phone","password","custom")) {
            when(identity.getClaims()).thenReturn(Map.of("firebase",Map.of("sign_in_provider",provider)));
            login().andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("AUTH_PROVIDER_NOT_ALLOWED"));
        }
        when(identity.getClaims()).thenReturn(Map.of());login().andExpect(status().isForbidden());assertThat(users.count()).isZero();
    }
    @Test void unverifiedOrInvalidEmailAndMissingUidRejected() throws Exception {
        when(identity.isEmailVerified()).thenReturn(false);login().andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        when(identity.isEmailVerified()).thenReturn(true);
        for(String bad:List.of("","not-an-email")) {when(identity.getEmail()).thenReturn(bad);login().andExpect(status().isUnauthorized());}
        when(identity.getEmail()).thenReturn(email);when(identity.getUid()).thenReturn(null);login().andExpect(status().isUnauthorized());assertThat(users.count()).isZero();
    }
    @Test void clientCannotSupplyRoleOrProvider() throws Exception {
        for(String field:List.of("role","provider","authProvider","status"))
            mvc.perform(post("/api/auth/firebase-login").contentType("application/json")
                    .content(json.writeValueAsString(Map.of("idToken",ID_TOKEN,field,"ADMIN"))))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        verifyNoInteractions(firebase);assertThat(users.count()).isZero();
    }
    @Test void googleLogoutRevokesJwtAndReloginUsesCurrentVersion() throws Exception {
        User u=legacy(User.Role.USER);String first=token();assertThat(version(first)).isZero();
        mvc.perform(post("/api/auth/logout").header("Authorization","Bearer "+first)).andExpect(status().isNoContent());
        assertThat(users.findById(u.getId()).orElseThrow().getTokenVersion()).isEqualTo(1);
        protectedGet(first,"/api/orders/my").andExpect(status().isUnauthorized());String next=token();
        assertThat(version(next)).isEqualTo(1);protectedGet(next,"/api/orders/my").andExpect(status().isOk());
    }
    @Test void databaseRoleAndStatusStillEnforcedAfterGoogleLogin() throws Exception {
        User u=legacy(User.Role.USER);String token=token();
        u=users.findById(u.getId()).orElseThrow();u.setRole(User.Role.ADMIN);users.saveAndFlush(u);
        protectedGet(token,"/api/orders").andExpect(status().isOk());
        u.setRole(User.Role.USER);users.saveAndFlush(u);protectedGet(token,"/api/orders").andExpect(status().isForbidden());
        u.setStatus(User.UserStatus.DISABLED);users.saveAndFlush(u);protectedGet(token,"/api/orders/my").andExpect(status().isForbidden());
    }
    @Test void sameUidConcurrentLoginCreatesOnlyOneUser() throws Exception {
        var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            Callable<Long> task=()->{try(var scoped=mockStatic(FirebaseAuth.class)) {
                scoped.when(FirebaseAuth::getInstance).thenReturn(firebase);start.await();
                return google.login(ID_TOKEN,UUID.randomUUID().toString()).getUser().id();
            }};
            var a=pool.submit(task);var b=pool.submit(task);start.countDown();
            assertThat(a.get(15,TimeUnit.SECONDS)).isEqualTo(b.get(15,TimeUnit.SECONDS));
        } finally {pool.shutdownNow();}
        assertThat(users.count()).isEqualTo(1);
    }
}
