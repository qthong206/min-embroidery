package com.minembroidery.shop.security;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.ResetPasswordRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.service.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.*;
import org.springframework.boot.test.system.*;
import org.springframework.boot.webmvc.test.autoconfigure.*;
import org.springframework.context.annotation.*;
import org.springframework.mail.MailSendException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.*;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import static com.minembroidery.shop.entity.OtpToken.OtpPurpose.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:reset-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("auth-mvp") @AutoConfigureMockMvc(print=MockMvcPrint.NONE)
@Import(PasswordResetIntegrationTests.TimeConfig.class)
@ExtendWith(OutputCaptureExtension.class)
class PasswordResetIntegrationTests {
    static final String OLD=" oldPassword1 ";
    static final String NEW=" newPassword2 ";
    static final String GENERIC="Nếu tài khoản phù hợp tồn tại, mã đặt lại mật khẩu sẽ được gửi.";
    static class TestClock extends Clock {
        final AtomicReference<Instant> time=new AtomicReference<>(Instant.parse("2032-01-01T00:00:00Z"));
        void advance(long seconds){time.updateAndGet(i->i.plusSeconds(seconds));}
        public Instant instant(){return time.get();}
        public ZoneId getZone(){return ZoneOffset.UTC;}
        public Clock withZone(ZoneId zone){return this;}
    }
    @TestConfiguration static class TimeConfig {
        @Bean @Primary TestClock resetClock(){return new TestClock();}
    }
    @MockitoBean FirebaseApp firebase;
    @MockitoBean VerificationEmailSender mail;
    @MockitoSpyBean VerificationOtpCodec codec;
    @MockitoSpyBean PasswordEncoder passwords;
    @Autowired UserRepository users;
    @Autowired OtpTokenRepository otps;
    @Autowired AuthUserRepository lockedUsers;
    @Autowired PasswordResetService resets;
    @Autowired LocalAuthService auth;
    @Autowired org.springframework.transaction.PlatformTransactionManager manager;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TestClock clock;
    private User user;
    private String ip;
    private final List<String> sent=new CopyOnWriteArrayList<>();
    @BeforeEach void setup() {
        otps.deleteAll();users.deleteAll();clock.advance(7200);ip=UUID.randomUUID().toString();sent.clear();
        user=new User();user.setFullName("Reset Test");user.setEmail(UUID.randomUUID()+"@example.test");
        user.setPasswordHash(passwords.encode(OLD));user.setStatus(User.UserStatus.ACTIVE);
        user.setAuthProvider(User.AuthProvider.LOCAL);user.setFirebaseUid("preserve-"+UUID.randomUUID());
        user.setRole(User.Role.ADMIN);user.setEmailVerifiedAt(now().minusDays(1));user=users.saveAndFlush(user);
        doReturn("012345","654321","123456","345678","456789","567890").when(codec).generate();
        doAnswer(call->{sent.add(call.getArgument(1));return null;}).when(mail).send(anyString(),anyString(),eq(RESET_PASSWORD));
    }
    private LocalDateTime now(){return LocalDateTime.ofInstant(clock.instant(),ZoneOffset.UTC);}
    private String body(Object value){return json.writeValueAsString(value);}
    private ResultActions forgot(String email) throws Exception {
        return mvc.perform(post("/api/auth/forgot-password").with(r->{r.setRemoteAddr(ip);return r;})
                .header("Authorization","Bearer stale").contentType("application/json").content(body(Map.of("email",email))));
    }
    private void forgot() throws Exception {forgot(user.getEmail()).andExpect(status().isAccepted()).andExpect(jsonPath("$.message").value(GENERIC));}
    private ResultActions reset(String email,String otp,String password) throws Exception {
        return mvc.perform(post("/api/auth/reset-password").with(r->{r.setRemoteAddr(ip);return r;})
                .header("Authorization","Bearer stale").contentType("application/json")
                .content(body(Map.of("email",email,"otp",otp,"newPassword",password))));
    }
    private ResultActions reset(String otp) throws Exception {return reset(user.getEmail(),otp,NEW);}
    private ResultActions login(String password) throws Exception {
        return mvc.perform(post("/api/auth/login").with(r->{r.setRemoteAddr(ip);return r;})
                .contentType("application/json").content(body(Map.of("email",user.getEmail(),"password",password))));
    }
    private String loginToken(String password) throws Exception {
        return json.readTree(login(password).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asText();
    }
    private User reload(){return users.findById(user.getId()).orElseThrow();}
    private OtpToken latest(){return otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(user.getEmail(),RESET_PASSWORD).orElseThrow();}
    private void save(){user=users.saveAndFlush(user);}
    private OtpToken verification() {
        OtpToken o=new OtpToken();o.setEmail(user.getEmail());o.setPurpose(VERIFY_EMAIL);
        o.setCodeHash(codec.hash(user.getEmail(),VERIFY_EMAIL,"999999"));o.setCreatedAt(now());o.setExpiresAt(now().plusMinutes(5));
        return otps.saveAndFlush(o);
    }
    @Test void forgotNormalizesAndStoresOnlyResetHmac(CapturedOutput output) throws Exception {
        String response=forgot(" "+user.getEmail().toUpperCase(Locale.ROOT)+" ")
                .andExpect(status().isAccepted()).andExpect(jsonPath("$.message").value(GENERIC))
                .andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsString();
        assertThat(sent).containsExactly("012345");OtpToken otp=latest();
        assertThat(otp.getPurpose()).isEqualTo(RESET_PASSWORD);assertThat(otp.getCodeHash()).hasSize(64).isNotEqualTo("012345");
        assertThat(codec.matches(otp.getCodeHash(),user.getEmail(),RESET_PASSWORD,"012345")).isTrue();
        assertThat(Duration.between(otp.getCreatedAt(),otp.getExpiresAt())).isEqualTo(Duration.ofMinutes(5));
        assertThat(response).doesNotContain("012345",otp.getCodeHash(),OLD,user.getPasswordHash(),"tokenVersion",user.getEmail());
        assertThat(output.getAll()).doesNotContain("012345",otp.getCodeHash(),OLD,user.getPasswordHash());
    }
    @Test void forgotIneligibleAccountsAllUseIdenticalResponseAndDoNotSend() throws Exception {
        String expected=forgot("missing@example.test").andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
        for(int state=0;state<4;state++) {
            user.setAuthProvider(state==0?User.AuthProvider.GOOGLE:User.AuthProvider.LOCAL);
            user.setStatus(state==1?User.UserStatus.PENDING_VERIFICATION:state==2?User.UserStatus.DISABLED:User.UserStatus.ACTIVE);
            if(state==3) user.setPasswordHash(null);
            save();clock.advance(3601);
            String actual=forgot(user.getEmail()).andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
            assertThat(actual).isEqualTo(expected);
        }
        assertThat(otps.count()).isZero();verifyNoInteractions(mail);
        assertThat(reload().getPasswordHash()).isNull();
    }
    @Test void cooldownAndHourlyLimitsDoNotDependOnAccountExistence() throws Exception {
        forgot();forgot(user.getEmail()).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("RATE_LIMITED"));
        String missing="missing-"+UUID.randomUUID()+"@example.test";
        forgot(missing).andExpect(status().isAccepted());
        forgot(missing).andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        for(int i=0;i<4;i++){clock.advance(60);forgot();forgot(missing).andExpect(status().isAccepted());}
        clock.advance(60);
        forgot(user.getEmail()).andExpect(status().isTooManyRequests());forgot(missing).andExpect(status().isTooManyRequests());
    }
    @Test void ipLimitAppliesEvenWithChangingUnknownEmails() throws Exception {
        for(int i=0;i<20;i++) forgot("missing"+i+"@example.test").andExpect(status().isAccepted());
        forgot("missing21@example.test").andExpect(status().isTooManyRequests());verifyNoInteractions(mail);
    }
    @Test void smtpFailureKeepsGenericResponseAndCanRetry(CapturedOutput output) throws Exception {
        doThrow(new MailSendException("SMTP_PRIVATE_DETAILS_SENTINEL")).when(mail).send(anyString(),anyString(),eq(RESET_PASSWORD));
        String response=forgot(user.getEmail()).andExpect(status().isAccepted()).andExpect(jsonPath("$.message").value(GENERIC))
                .andReturn().getResponse().getContentAsString();
        assertThat(response).doesNotContain("SMTP_PRIVATE_DETAILS_SENTINEL","012345");
        assertThat(output.getAll()).contains("Password reset email delivery unavailable").doesNotContain("SMTP_PRIVATE_DETAILS_SENTINEL","012345");
        Long first=latest().getId();clock.advance(60);
        doAnswer(call->{sent.add(call.getArgument(1));return null;}).when(mail).send(anyString(),anyString(),eq(RESET_PASSWORD));
        forgot();assertThat(sent).containsExactly("654321");assertThat(otps.findById(first).orElseThrow().getConsumedAt()).isNotNull();
    }
    @Test void reissueInvalidatesResetOnlyAndOldCodeStopsWorking() throws Exception {
        OtpToken verify=verification();forgot();Long old=latest().getId();clock.advance(60);forgot();
        assertThat(otps.findById(old).orElseThrow().getConsumedAt()).isNotNull();
        assertThat(otps.findById(verify.getId()).orElseThrow().getConsumedAt()).isNull();
        reset("012345").andExpect(status().isBadRequest());reset("654321").andExpect(status().isOk());
        assertThat(otps.findById(verify.getId()).orElseThrow().getConsumedAt()).isNull();
    }
    @Test void persistedCooldownSurvivesNewLimiter() throws Exception {
        forgot();
        var fresh=new PasswordResetService(lockedUsers,otps,passwords,codec,mail,new AuthRateLimiter(clock),clock,manager);
        fresh.forgot(user.getEmail(),ip);assertThat(sent).hasSize(1);
        clock.advance(60);fresh.forgot(user.getEmail(),ip);assertThat(sent).hasSize(2);
    }
    @Test void successfulResetPreservesIdentityRevokesTokensAndChangesPassword(CapturedOutput output) throws Exception {
        String before=loginToken(OLD);clock.advance(1);String other=loginToken(OLD);
        OtpToken verify=verification();forgot();
        String response=reset(" "+user.getEmail().toUpperCase(Locale.ROOT)+" ","012345",NEW)
                .andExpect(status().isOk()).andExpect(jsonPath("$.accessToken").doesNotExist())
                .andExpect(jsonPath("$.token").doesNotExist()).andReturn().getResponse().getContentAsString();
        User after=reload();assertThat(passwords.matches(NEW,after.getPasswordHash())).isTrue();
        assertThat(passwords.matches(NEW.trim(),after.getPasswordHash())).isFalse();
        assertThat(after.getTokenVersion()).isEqualTo(1);
        assertThat(after.getId()).isEqualTo(user.getId());assertThat(after.getRole()).isEqualTo(user.getRole());
        assertThat(after.getStatus()).isEqualTo(user.getStatus());assertThat(after.getAuthProvider()).isEqualTo(user.getAuthProvider());
        assertThat(after.getFirebaseUid()).isEqualTo(user.getFirebaseUid());assertThat(after.getEmail()).isEqualTo(user.getEmail());
        assertThat(after.getEmailVerifiedAt()).isEqualTo(user.getEmailVerifiedAt());
        assertThat(latest().getConsumedAt()).isNotNull();assertThat(otps.findById(verify.getId()).orElseThrow().getConsumedAt()).isNull();
        login(OLD).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        for(String token:List.of(before,other)) mvc.perform(get("/api/orders/my").header("Authorization","Bearer "+token)).andExpect(status().isUnauthorized());
        String next=loginToken(NEW);mvc.perform(get("/api/orders/my").header("Authorization","Bearer "+next)).andExpect(status().isOk());
        assertThat(response).doesNotContain(NEW,after.getPasswordHash(),"012345","tokenVersion");
        assertThat(output.getAll()).doesNotContain(NEW,after.getPasswordHash(),"012345",before,other,next);
    }
    @Test void wrongAttemptsCommitAndFifthLocksChallenge() throws Exception {
        forgot();
        for(int attempt=1;attempt<=5;attempt++) {
            reset("000000").andExpect(status().is(attempt==5?429:400))
                    .andExpect(jsonPath("$.code").value(attempt==5?"OTP_ATTEMPTS_EXCEEDED":"OTP_INVALID_OR_EXPIRED"));
            assertThat(latest().getAttemptCount()).isEqualTo(attempt);
        }
        reset("012345").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("OTP_ATTEMPTS_EXCEEDED"));
        assertThat(reload().getPasswordHash()).isEqualTo(user.getPasswordHash());assertThat(reload().getTokenVersion()).isZero();
    }
    @Test void exactExpiryBoundaryRejectsCorrectCode() throws Exception {
        forgot();clock.advance(300);reset("012345").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OTP_INVALID_OR_EXPIRED"));
        assertThat(reload().getTokenVersion()).isZero();
    }
    @Test void consumedCodeCannotBeReused() throws Exception {
        forgot();reset("012345").andExpect(status().isOk());reset("012345").andExpect(status().isBadRequest());
        assertThat(reload().getTokenVersion()).isEqualTo(1);
    }
    @Test void verificationPurposeAndHmacCannotBeUsedForReset() throws Exception {
        OtpToken verify=verification();reset("999999").andExpect(status().isBadRequest());
        forgot();reset("999999").andExpect(status().isBadRequest());
        OtpToken reset=latest();reset.setCodeHash(verify.getCodeHash());otps.saveAndFlush(reset);
        reset("999999").andExpect(status().isBadRequest());
        assertThat(otps.findById(verify.getId()).orElseThrow().getAttemptCount()).isZero();
        assertThat(otps.findById(verify.getId()).orElseThrow().getConsumedAt()).isNull();
    }
    @Test void absentAccountAndAbsentChallengeHaveSameResetError() throws Exception {
        String expected=reset("012345").andExpect(status().isBadRequest()).andReturn().getResponse().getContentAsString();
        String actual=reset("missing@example.test","012345",NEW).andExpect(status().isBadRequest()).andReturn().getResponse().getContentAsString();
        assertThat(actual).isEqualTo(expected);
    }
    @Test void eligibilityIsRecheckedAfterChallengeWasIssued() throws Exception {
        forgot();
        user.setStatus(User.UserStatus.DISABLED);save();reset("012345").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("AUTH_STATE_CONFLICT"));
        user.setStatus(User.UserStatus.PENDING_VERIFICATION);save();reset("012345").andExpect(status().isConflict());
        user.setStatus(User.UserStatus.ACTIVE);user.setAuthProvider(User.AuthProvider.GOOGLE);save();reset("012345").andExpect(status().isConflict());
        user.setAuthProvider(User.AuthProvider.LOCAL);user.setPasswordHash(null);save();reset("012345").andExpect(status().isConflict());
        assertThat(reload().getTokenVersion()).isZero();assertThat(latest().getConsumedAt()).isNull();
    }
    @Test void passwordPolicyValidationDoesNotConsumeOrIncrementAttempts() throws Exception {
        forgot();
        for(String bad:List.of("short1","abcdefgh","12345678","é".repeat(36)+"1"))
            reset(user.getEmail(),"012345",bad).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.fieldErrors.newPassword").exists());
        assertThat(latest().getAttemptCount()).isZero();assertThat(latest().getConsumedAt()).isNull();
    }
    @Test void concurrentResetOneSuccessOnly() throws Exception {
        forgot();var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            Callable<Integer> task=()->{start.await();return reset("012345").andReturn().getResponse().getStatus();};
            var a=pool.submit(task);var b=pool.submit(task);start.countDown();
            assertThat(List.of(a.get(15,TimeUnit.SECONDS),b.get(15,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,400);
        } finally {pool.shutdownNow();}
        assertThat(reload().getTokenVersion()).isEqualTo(1);assertThat(latest().getConsumedAt()).isNotNull();
    }
    @Test void concurrentIncorrectAttemptsBothPersist() throws Exception {
        forgot();var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            Callable<Integer> task=()->{start.await();return reset("000000").andReturn().getResponse().getStatus();};
            var a=pool.submit(task);var b=pool.submit(task);start.countDown();
            assertThat(a.get(15,TimeUnit.SECONDS)).isEqualTo(400);assertThat(b.get(15,TimeUnit.SECONDS)).isEqualTo(400);
        } finally {pool.shutdownNow();}
        assertThat(latest().getAttemptCount()).isEqualTo(2);
    }
    @Test void resetAndAlreadyAuthenticatedLogoutDoNotLoseIncrement() throws Exception {
        forgot();var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            var a=pool.submit(()->{start.await();return reset("012345").andReturn().getResponse().getStatus();});
            var b=pool.submit(()->{start.await();auth.logout(user.getId());return true;});start.countDown();
            assertThat(a.get(15,TimeUnit.SECONDS)).isEqualTo(200);assertThat(b.get(15,TimeUnit.SECONDS)).isTrue();
        } finally {pool.shutdownNow();}
        assertThat(reload().getTokenVersion()).isEqualTo(2);assertThat(passwords.matches(NEW,reload().getPasswordHash())).isTrue();
    }
    @Test void unexpectedHashingFailureRollsBackEntireReset() throws Exception {
        forgot();doThrow(new IllegalStateException("INTERNAL_HASH_FAILURE")).when(passwords).encode(NEW);
        String response=reset("012345").andExpect(status().isInternalServerError()).andReturn().getResponse().getContentAsString();
        assertThat(response).doesNotContain("INTERNAL_HASH_FAILURE",NEW,"012345");
        assertThat(reload().getPasswordHash()).isEqualTo(user.getPasswordHash());assertThat(reload().getTokenVersion()).isZero();
        assertThat(latest().getConsumedAt()).isNull();
    }
    @Test void publicEndpointsValidateWhileLogoutRemainsProtected() throws Exception {
        for(String endpoint:List.of("/api/auth/forgot-password","/api/auth/reset-password"))
            mvc.perform(post(endpoint).header("Authorization","Bearer expired").contentType("application/json").content("{}"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(post("/api/auth/reset-password").contentType("application/json")
                .content(body(Map.of("email",user.getEmail(),"otp","012345","newPassword",NEW,"status","ACTIVE"))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/logout")).andExpect(status().isUnauthorized());
    }
}
