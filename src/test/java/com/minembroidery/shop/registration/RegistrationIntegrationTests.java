package com.minembroidery.shop.registration;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.*;
import com.minembroidery.shop.service.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.*;
import org.springframework.boot.test.system.*;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.*;
import org.springframework.mail.MailSendException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.*;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static com.minembroidery.shop.entity.OtpToken.OtpPurpose.*;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:register-tests;MODE=MySQL;DB_CLOSE_DELAY=-1", "spring.jpa.mapping-resources="})
@ActiveProfiles("auth-mvp") @AutoConfigureMockMvc
@Import(RegistrationIntegrationTests.TimeConfig.class)
@ExtendWith(OutputCaptureExtension.class)
class RegistrationIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoSpyBean VerificationOtpCodec codec;
    @Autowired RegistrationService registrations;
    @Autowired UserRepository users;
    @Autowired OtpTokenRepository otps;
    @Autowired PasswordEncoder passwords;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TestClock clock;
    @Autowired org.springframework.context.ApplicationContext application;
    private String email;
    private String ip;
    private final String password=" password1 ";
    private final List<String> delivered=new CopyOnWriteArrayList<>();
    static class TestClock extends Clock {
        private final AtomicReference<Instant> instant=new AtomicReference<>(Instant.parse("2030-01-01T00:00:00Z"));
        void advance(long seconds){instant.updateAndGet(i->i.plusSeconds(seconds));}
        public ZoneId getZone(){return ZoneOffset.UTC;}
        public Clock withZone(ZoneId zone){return this;}
        public Instant instant(){return instant.get();}
    }
    @TestConfiguration static class TimeConfig {
        @Bean @Primary TestClock testClock(){return new TestClock();}
    }
    @BeforeEach void setup() {
        otps.deleteAll();users.deleteAll();clock.advance(7200);
        email="test-"+UUID.randomUUID()+"@example.test";ip="test-"+UUID.randomUUID();
        delivered.clear();
        doReturn("012345","654321","123456").when(codec).generate();
        doAnswer(call->{delivered.add(call.getArgument(1));return null;}).when(mail)
                .send(anyString(),anyString(),eq(VERIFY_EMAIL),anyString());
    }
    private String body(Object value){return json.writeValueAsString(value);}
    private void register() throws Exception {
        mvc.perform(post("/api/auth/register").with(r->{r.setRemoteAddr(ip);return r;})
            .contentType("application/json").content(body(Map.of("fullName"," Test User ","email"," "+email.toUpperCase(Locale.ROOT)+" ","password",password))))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.token").doesNotExist())
            .andExpect(jsonPath("$.accessToken").doesNotExist());
    }
    private org.springframework.test.web.servlet.ResultActions verifyRequest(String otp) throws Exception {
        return mvc.perform(post("/api/auth/verify-email").with(r->{r.setRemoteAddr(ip);return r;})
            .contentType("application/json").content(body(Map.of("email",email,"otp",otp))));
    }
    private org.springframework.test.web.servlet.ResultActions resend() throws Exception {
        return mvc.perform(post("/api/auth/resend-verification").with(r->{r.setRemoteAddr(ip);return r;})
            .contentType("application/json").content(body(Map.of("email",email))));
    }
    private OtpToken latest(){return otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(email,VERIFY_EMAIL).orElseThrow();}
    @Test void validRegistrationNormalizesAndHashesWithoutLeaks(CapturedOutput output) throws Exception {
        register();User u=users.findByEmail(email).orElseThrow();
        assertThat(u.getFullName()).isEqualTo("Test User");assertThat(u.getRole()).isEqualTo(User.Role.USER);
        assertThat(u.getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
        assertThat(u.getAuthProvider()).isEqualTo(User.AuthProvider.LOCAL);assertThat(u.getEmailVerifiedAt()).isNull();
        assertThat(passwords.matches(password,u.getPasswordHash())).isTrue();
        assertThat(passwords.matches(password.trim(),u.getPasswordHash())).isFalse();
        assertThat(delivered).containsExactly("012345");
        assertThat(latest().getCodeHash()).hasSize(64).isNotEqualTo("012345");
        assertThat(codec.matches(latest().getCodeHash(),email,VERIFY_EMAIL,"012345")).isTrue();
        assertThat(Duration.between(latest().getCreatedAt(),latest().getExpiresAt())).isEqualTo(Duration.ofMinutes(5));
        assertThat(output.getAll()).doesNotContain(password,u.getPasswordHash(),latest().getCodeHash(),"012345");
    }
    @Test void duplicateDoesNotOverwritePendingOrSendAgain() throws Exception {
        register();User before=users.findByEmail(email).orElseThrow();
        mvc.perform(post("/api/auth/register").contentType("application/json")
            .content(body(Map.of("fullName","Overwrite","email",email,"password","different1"))))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMAIL_ALREADY_REGISTERED"));
        User after=users.findByEmail(email).orElseThrow();assertThat(after.getId()).isEqualTo(before.getId());
        assertThat(after.getPasswordHash()).isEqualTo(before.getPasswordHash());assertThat(after.getFullName()).isEqualTo(before.getFullName());
        assertThat(delivered).hasSize(1);
    }
    @Test void rejectsWeakPasswordsAndPrivilegedOrUnknownFields() throws Exception {
        for(String weak:List.of("abc123","abcdefgh","12345678","a".repeat(72)+"1","ế".repeat(24)+"1")) {
            mvc.perform(post("/api/auth/register").contentType("application/json")
                .content(body(Map.of("fullName","Test","email",email,"password",weak))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        for(String field:List.of("role","status","provider","authProvider")) {
            var payload=new HashMap<String,String>(Map.of("fullName","Test","email",email,"password",password));payload.put(field,"ADMIN");
            mvc.perform(post("/api/auth/register").contentType("application/json").content(body(payload)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        assertThat(users.count()).isZero();verifyNoInteractions(mail);
    }
    @Test void smtpFailurePreservesPendingAndDoesNotExposeSecrets(CapturedOutput output) throws Exception {
        doThrow(new MailSendException("smtp-password SECRET 012345")).when(mail)
                .send(anyString(),anyString(),eq(VERIFY_EMAIL),anyString());
        String response=mvc.perform(post("/api/auth/register").contentType("application/json")
            .content(body(Map.of("fullName","Test","email",email,"password",password))))
            .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("EMAIL_DELIVERY_UNAVAILABLE"))
            .andReturn().getResponse().getContentAsString();
        assertThat(users.findByEmail(email)).isPresent();assertThat(latest().getConsumedAt()).isNull();
        assertThat(response+output.getAll()).doesNotContain("smtp-password","SECRET","012345",password,latest().getCodeHash());
        clock.advance(60);doNothing().when(mail)
                .send(anyString(),anyString(),eq(VERIFY_EMAIL),anyString());resend().andExpect(status().isAccepted());
    }
    @Test void correctOtpActivatesOnceAndDoesNotIssueJwt() throws Exception {
        register();verifyRequest("012345").andExpect(status().isOk()).andExpect(jsonPath("$.accessToken").doesNotExist());
        User u=users.findByEmail(email).orElseThrow();assertThat(u.getStatus()).isEqualTo(User.UserStatus.ACTIVE);
        assertThat(u.getEmailVerifiedAt()).isNotNull();assertThat(latest().getConsumedAt()).isNotNull();
        verifyRequest("012345").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OTP_INVALID_OR_EXPIRED"));
    }
    @Test void wrongAttemptsCommitAndFifthLocksEvenCorrectCode() throws Exception {
        register();
        for(int i=1;i<=5;i++) {
            verifyRequest("999999").andExpect(status().is(i==5?429:400));
            assertThat(latest().getAttemptCount()).isEqualTo(i);
        }
        verifyRequest("012345").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("OTP_ATTEMPTS_EXCEEDED"));
        assertThat(users.findByEmail(email).orElseThrow().getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
    }
    @Test void expirationBoundaryAndPurposeAreEnforced() throws Exception {
        register();clock.advance(300);verifyRequest("012345").andExpect(status().isBadRequest());
        OtpToken reset=new OtpToken();reset.setEmail(email);reset.setPurpose(RESET_PASSWORD);
        reset.setCodeHash(codec.hash(email,RESET_PASSWORD,"111111"));reset.setCreatedAt(LocalDateTime.ofInstant(clock.instant(),ZoneOffset.UTC));
        reset.setExpiresAt(reset.getCreatedAt().plusMinutes(5));otps.saveAndFlush(reset);
        verifyRequest("111111").andExpect(status().isBadRequest());
        assertThat(otps.findById(reset.getId()).orElseThrow().getConsumedAt()).isNull();
    }
    @Test void resendCooldownInvalidatesOldOtpAndKeepsNewOtpUsable() throws Exception {
        register();Long old=latest().getId();resend().andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        clock.advance(60);resend().andExpect(status().isAccepted());assertThat(delivered).containsExactly("012345","654321");
        assertThat(otps.findById(old).orElseThrow().getConsumedAt()).isNotNull();
        verifyRequest("012345").andExpect(status().isBadRequest());verifyRequest("654321").andExpect(status().isOk());
    }
    @Test void resendDoesNotEnumerateUnknownActiveGoogleDisabledOrMailFailure() throws Exception {
        String expected="Nếu tài khoản phù hợp tồn tại, mã xác minh sẽ được gửi.";
        resend().andExpect(status().isAccepted()).andExpect(jsonPath("$.message").value(expected));
        for(User.UserStatus state:User.UserStatus.values()) {
            clock.advance(60);User u=new User();u.setFullName("Test");u.setEmail(email);
            u.setAuthProvider(state==User.UserStatus.PENDING_VERIFICATION?User.AuthProvider.GOOGLE:User.AuthProvider.LOCAL);u.setStatus(state);
            users.saveAndFlush(u);resend().andExpect(status().isAccepted()).andExpect(jsonPath("$.message").value(expected));users.deleteAll();
        }
        verifyNoInteractions(mail);
    }
    @Test void resendFailureStillReturnsGenericAccepted() throws Exception {
        register();clock.advance(60);doThrow(new MailSendException("secret upstream")).when(mail)
                .send(anyString(),anyString(),eq(VERIFY_EMAIL),anyString());
        resend().andExpect(status().isAccepted()).andExpect(jsonPath("$.message").value("Nếu tài khoản phù hợp tồn tại, mã xác minh sẽ được gửi."));
    }
    @Test void concurrentVerificationOnlyOneSucceeds() throws Exception {
        register();CountDownLatch start=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)) {
            Callable<Integer> task=()->{start.await();try{registrations.verify(email,"012345",ip);return 200;}catch(AuthFlowException e){return e.getStatus();}};
            var a=pool.submit(task);var b=pool.submit(task);start.countDown();
            assertThat(List.of(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,400);
        }
        assertThat(users.findByEmail(email).orElseThrow().getStatus()).isEqualTo(User.UserStatus.ACTIVE);
    }
    @Test void databaseCooldownSurvivesInMemoryLimiterRestart() throws Exception {
        register();
        AuthRateLimiter restarted=new AuthRateLimiter(clock);
        // A new limiter has no history; persisted challenge time must still prevent sending another code.
        RegistrationService service=new RegistrationService(users,
            application.getBean(AuthUserRepository.class),otps,passwords,codec,mail,restarted,clock,
            application.getBean(org.springframework.transaction.PlatformTransactionManager.class));
        service.resend(email,ip);
        assertThat(delivered).hasSize(1);
        assertThat(otps.count()).isEqualTo(1);
    }
    @Test void parallelWrongAttemptsAreNotLost() throws Exception {
        register();CountDownLatch start=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)) {
            Callable<Integer> task=()->{start.await();try{registrations.verify(email,"999999",ip);return 200;}catch(AuthFlowException e){return e.getStatus();}};
            var a=pool.submit(task);var b=pool.submit(task);start.countDown();
            assertThat(a.get(10,TimeUnit.SECONDS)).isEqualTo(400);assertThat(b.get(10,TimeUnit.SECONDS)).isEqualTo(400);
        }
        assertThat(latest().getAttemptCount()).isEqualTo(2);
    }
    @Test void onlyIntendedEndpointsArePublic() throws Exception {
        mvc.perform(post("/api/auth/register").header("Authorization","Bearer stale").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/verify-email").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/resend-verification").contentType("application/json").content("{}"))
            .andExpect(status().isBadRequest());
        for(String endpoint:List.of("/api/cart","/api/orders/my","/api/addresses"))
            mvc.perform(get(endpoint)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout")).andExpect(status().isUnauthorized());
    }
}
