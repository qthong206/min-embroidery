package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.OtpToken;
import com.minembroidery.shop.entity.OtpToken.OtpPurpose;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.OtpTokenRepository;
import com.minembroidery.shop.security.VerificationOtpCodec;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/** Shared challenge rules. Caller owns the transaction and locks the user first.
 * Invalid attempts return a failure rather than throwing it, so the caller can commit them.
 */
public final class OtpChallenges {
    private final OtpTokenRepository otps;
    private final VerificationOtpCodec codec;
    private final Clock clock;
    public OtpChallenges(OtpTokenRepository otps, VerificationOtpCodec codec, Clock clock) {
        this.otps = otps; this.codec = codec; this.clock = clock;
    }
    public OtpToken latest(String email, OtpPurpose purpose) {
        return otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(email, purpose).orElse(null);
    }
    public boolean coolingDown(String email, OtpPurpose purpose) {
        OtpToken previous = latest(email, purpose);
        return previous != null && previous.getCreatedAt().plusSeconds(60).isAfter(now());
    }
    /** Returns plaintext only for immediate email delivery. Never log this return value. */
    public String issue(String email, OtpPurpose purpose) {
        OtpToken previous = latest(email, purpose);
        String code = codec.generate();
        while (previous != null && codec.matches(previous.getCodeHash(), email, purpose, code)) code = codec.generate();
        closeOpen(email, purpose);
        OtpToken otp = new OtpToken();
        otp.setEmail(email); otp.setPurpose(purpose);
        otp.setCodeHash(codec.hash(email, purpose, code)); otp.setCreatedAt(now());
        otp.setExpiresAt(otp.getCreatedAt().plusMinutes(5));
        otps.saveAndFlush(otp);
        return code;
    }
    public AuthFlowException validate(OtpToken otp, String email, OtpPurpose purpose, String code) {
        if (otp == null || otp.getPurpose() != purpose || !email.equals(otp.getEmail())
                || otp.getConsumedAt() != null || !otp.getExpiresAt().isAfter(now())) return invalid();
        if (otp.getAttemptCount() >= 5) return exhausted();
        if (!codec.matches(otp.getCodeHash(), email, purpose, code)) {
            otp.setAttemptCount(otp.getAttemptCount() + 1);
            return otp.getAttemptCount() >= 5 ? exhausted() : invalid();
        }
        return null;
    }
    public void closeOpen(String email, OtpPurpose purpose) {
        otps.consumeOpenChallenges(email, purpose, now());
    }
    public AuthFlowException invalid() {
        return new AuthFlowException(400, "OTP_INVALID_OR_EXPIRED", "Mã xác minh không hợp lệ hoặc đã hết hạn.");
    }
    private AuthFlowException exhausted() {
        return new AuthFlowException(429, "OTP_ATTEMPTS_EXCEEDED", "Đã vượt số lần thử. Vui lòng yêu cầu mã mới.");
    }
    private LocalDateTime now() { return LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC); }
}
