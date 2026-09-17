package com.minembroidery.shop.service;
/** Never log arguments. Implementations must not include a password or hash in the message. */
public interface VerificationEmailSender {
    void send(String email, String otp);
}
