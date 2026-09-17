package com.minembroidery.shop.repository;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:auth-mvp-tests;MODE=MySQL;DB_CLOSE_DELAY=-1", "spring.jpa.mapping-resources="})
@ActiveProfiles("auth-mvp")
class AuthModelPersistenceTests {
    @MockitoBean FirebaseApp firebaseApp;
    @Autowired UserRepository users;
    @Autowired AuthUserRepository authUsers;
    @Autowired OtpTokenRepository otps;
    @Autowired PlatformTransactionManager transactions;

    @Test void newMappingPreservesIdentityAndVersionUpdatesPersist() {
        User user = new User(); user.setFullName("Test");user.setEmail("mapping@example.test");
        user.setRole(User.Role.ADMIN);user.setAuthProvider(User.AuthProvider.GOOGLE);user.setFirebaseUid("fixed-uid");
        user = users.saveAndFlush(user);Long id = user.getId();
        assertThat(authUsers.incrementTokenVersion(id)).isEqualTo(1);
        assertThat(authUsers.incrementTokenVersion(id)).isEqualTo(1);
        User loaded = users.findById(id).orElseThrow();
        assertThat(loaded.getTokenVersion()).isEqualTo(2L);
        java.util.concurrent.CompletableFuture.allOf(
            java.util.stream.IntStream.range(0,4).mapToObj(i -> java.util.concurrent.CompletableFuture.runAsync(
                () -> authUsers.incrementTokenVersion(id))).toArray(java.util.concurrent.CompletableFuture[]::new)
        ).join();
        assertThat(users.findById(id).orElseThrow().getTokenVersion()).isEqualTo(6L);
        assertThat(loaded.getRole()).isEqualTo(User.Role.ADMIN);
        assertThat(loaded.getFirebaseUid()).isEqualTo("fixed-uid");
        assertThat(loaded.getPasswordHash()).isNull();
        assertThat(loaded.getStatus()).isEqualTo(User.UserStatus.PENDING_VERIFICATION);
        new TransactionTemplate(transactions).execute(status -> {
            assertThat(authUsers.findByEmailForUpdate("mapping@example.test")).isPresent();return null;
        });
        users.deleteById(id);
    }
    @Test void challengeLookupSeparatesPurposeAndNeverFallsBackToOlderConsumedChallenge() {
        LocalDateTime now = LocalDateTime.now();
        for (int i=0;i<3;i++) {
            OtpToken otp = new OtpToken();otp.setEmail("otp@example.test");
            otp.setPurpose(i==2 ? OtpToken.OtpPurpose.RESET_PASSWORD : OtpToken.OtpPurpose.VERIFY_EMAIL);
            otp.setCodeHash("a".repeat(64));otp.setCreatedAt(now.plusSeconds(i));otp.setExpiresAt(now.plusMinutes(5));
            if(i==1)otp.setConsumedAt(now.plusSeconds(1));
            otps.saveAndFlush(otp);
        }
        assertThat(otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc("otp@example.test",OtpToken.OtpPurpose.VERIFY_EMAIL))
            .get().extracting(OtpToken::getConsumedAt).isNotNull();
        assertThat(otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc("otp@example.test",OtpToken.OtpPurpose.RESET_PASSWORD))
            .get().extracting(OtpToken::getConsumedAt).isNull();
        otps.deleteAll();
    }
}
