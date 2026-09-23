package com.minembroidery.shop.service;
import com.minembroidery.shop.entity.OtpToken.OtpPurpose;
/** Shared sender for both OTP purposes. Never log arguments or send passwords/hashes. */
public interface VerificationEmailSender {
    default void send(String email, String otp) { send(email, otp, OtpPurpose.VERIFY_EMAIL); }
    void send(String email, String otp, OtpPurpose purpose);
    default void send(String email, String otp, OtpPurpose purpose, String customerName) {
        send(email, otp, purpose);
    }
}
