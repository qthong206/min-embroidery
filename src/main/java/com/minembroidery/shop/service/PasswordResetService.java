package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.ResetPasswordRequest;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.AuthUserRepository;
import com.minembroidery.shop.repository.OtpTokenRepository;
import com.minembroidery.shop.security.AuthRateLimiter;
import com.minembroidery.shop.security.PasswordPolicy;
import com.minembroidery.shop.security.VerificationOtpCodec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Clock;
import java.util.Map;
import static com.minembroidery.shop.entity.OtpToken.OtpPurpose.RESET_PASSWORD;

@Service @Profile("auth-mvp")
public class PasswordResetService {
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private final AuthUserRepository users;
    private final PasswordEncoder passwords;
    private final VerificationEmailSender emails;
    private final AuthRateLimiter limits;
    private final OtpChallenges challenges;
    private final TransactionTemplate tx;

    public PasswordResetService(AuthUserRepository users, OtpTokenRepository otps,
            PasswordEncoder passwords, VerificationOtpCodec codec, VerificationEmailSender emails,
            AuthRateLimiter limits, Clock clock, PlatformTransactionManager manager) {
        this.users = users; this.passwords = passwords; this.emails = emails; this.limits = limits;
        this.challenges = new OtpChallenges(otps, codec, clock);
        this.tx = new TransactionTemplate(manager);
    }
    public void forgot(String email, String ip) {
        // Account-independent quotas: eligibility must never affect the HTTP response.
        limits.forgot(email, ip);
        String code = tx.execute(status -> {
            User user = users.findByEmailForUpdate(email).orElse(null);
            if (!eligible(user) || challenges.coolingDown(email, RESET_PASSWORD)) return null;
            return challenges.issue(email, RESET_PASSWORD);
        });
        // Commit before SMTP. Failure leaves a recoverable challenge and returns generic 202.
        if (code != null) {
            try { emails.send(email, code, RESET_PASSWORD); }
            catch (MailException ex) {
                // Log only the safe exception type, never provider diagnostics or the OTP.
                log.warn("Password reset email delivery unavailable ({})",ex.getClass().getSimpleName());
            }
        }
    }
    public void reset(ResetPasswordRequest request, String ip) {
        if (!PasswordPolicy.isValid(request.getNewPassword())) {
            throw new AuthFlowException(400, "VALIDATION_ERROR", "Dữ liệu không hợp lệ.",
                    Map.of("newPassword", "Mật khẩu cần ít nhất 8 ký tự, một chữ, một số và không quá 72 byte UTF-8."), 0);
        }
        limits.reset(request.getEmail(), ip);
        // Failures are thrown only after commit so incorrect attempts remain durable.
        AuthFlowException failure = tx.execute(status -> {
            User user = users.findByEmailForUpdate(request.getEmail()).orElse(null);
            if (user == null) return challenges.invalid();
            var otp = challenges.latest(request.getEmail(), RESET_PASSWORD);
            AuthFlowException otpFailure = challenges.validate(otp, request.getEmail(), RESET_PASSWORD, request.getOtp());
            if (otpFailure != null) return otpFailure;
            if (!eligible(user)) return new AuthFlowException(409, "AUTH_STATE_CONFLICT", "Không thể thực hiện yêu cầu đặt lại mật khẩu.");
            user.setPasswordHash(passwords.encode(request.getNewPassword()));
            // The pessimistic user lock serializes resets with each other AND logout's atomic UPDATE.
            user.setTokenVersion(Math.addExact(user.getTokenVersion(), 1L));
            challenges.closeOpen(request.getEmail(), RESET_PASSWORD);
            return null;
        });
        if (failure != null) throw failure;
    }
    private boolean eligible(User user) {
        return user != null && user.getAuthProvider() == User.AuthProvider.LOCAL
                && user.getStatus() == User.UserStatus.ACTIVE && user.getPasswordHash() != null;
    }
}
