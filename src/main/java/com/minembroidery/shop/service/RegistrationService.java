package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.RegisterRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.*;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.time.*;
import java.util.Map;
import static com.minembroidery.shop.entity.OtpToken.OtpPurpose.VERIFY_EMAIL;

@Service @Profile("auth-mvp")
public class RegistrationService {
    private static final Logger log=LoggerFactory.getLogger(RegistrationService.class);
    private final UserRepository users;
    private final AuthUserRepository lockedUsers;
    private final OtpTokenRepository otps;
    private final PasswordEncoder passwords;
    private final VerificationOtpCodec codec;
    private final VerificationEmailSender emails;
    private final AuthRateLimiter limits;
    private final Clock clock;
    private final TransactionTemplate tx;
    // Deliberately not a record: never generate a toString containing the plaintext OTP.
    private static final class Delivery {
        final String email; final String code;
        Delivery(String email,String code){this.email=email;this.code=code;}
    }
    public RegistrationService(UserRepository users,AuthUserRepository lockedUsers,OtpTokenRepository otps,
            PasswordEncoder passwords,VerificationOtpCodec codec,VerificationEmailSender emails,
            AuthRateLimiter limits,Clock clock,PlatformTransactionManager manager) {
        this.users=users;this.lockedUsers=lockedUsers;this.otps=otps;this.passwords=passwords;
        this.codec=codec;this.emails=emails;this.limits=limits;this.clock=clock;this.tx=new TransactionTemplate(manager);
    }
    public void register(RegisterRequest request,String ip) {
        if(!PasswordPolicy.isValid(request.getPassword())) throw new AuthFlowException(400,"VALIDATION_ERROR",
                "Dữ liệu không hợp lệ.",Map.of("password","Mật khẩu cần ít nhất 8 ký tự, một chữ, một số và không quá 72 byte UTF-8."),0);
        limits.register(request.getEmail(),ip);
        Delivery delivery;
        try {
            delivery=tx.execute(status -> {
                if(users.existsByEmail(request.getEmail())) throw duplicate();
                User user=new User();user.setEmail(request.getEmail());user.setFullName(request.getFullName());
                user.setPasswordHash(passwords.encode(request.getPassword()));
                user.setAuthProvider(User.AuthProvider.LOCAL);user.setRole(User.Role.USER);
                user.setStatus(User.UserStatus.PENDING_VERIFICATION);user.setCreatedAt(now());user.setUpdatedAt(now());
                users.saveAndFlush(user);
                return createChallenge(user.getEmail());
            });
        } catch(DataIntegrityViolationException ex) {
            // A concurrent registration may win the database unique constraint.
            if(users.existsByEmail(request.getEmail())) throw duplicate();
            throw ex;
        }
        limits.noteSent(request.getEmail());
        if(!deliver(delivery)) throw new AuthFlowException(503,"EMAIL_DELIVERY_UNAVAILABLE",
                "Tài khoản đang chờ xác minh. Vui lòng yêu cầu gửi lại mã sau.");
    }
    public void verify(String email,String code,String ip) {
        limits.verify(email,ip);
        // Return the failure from the transaction, then throw AFTER commit so attempts are durable.
        AuthFlowException failure=tx.execute(status -> {
            User user=lockedUsers.findByEmailForUpdate(email).orElse(null);
            if(user==null) return invalidOtp();
            OtpToken otp=otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(email,VERIFY_EMAIL).orElse(null);
            if(otp==null || otp.getConsumedAt()!=null || !otp.getExpiresAt().isAfter(now())) return invalidOtp();
            if(otp.getAttemptCount()>=5) return exhausted();
            if(!codec.matches(otp.getCodeHash(),email,VERIFY_EMAIL,code)) {
                otp.setAttemptCount(otp.getAttemptCount()+1);
                return otp.getAttemptCount()>=5 ? exhausted() : invalidOtp();
            }
            if(!eligible(user)) return new AuthFlowException(409,"AUTH_STATE_CONFLICT","Tài khoản không phù hợp để xác minh.");
            LocalDateTime instant=now();otp.setConsumedAt(instant);
            user.setStatus(User.UserStatus.ACTIVE);user.setEmailVerifiedAt(instant);
            return null;
        });
        if(failure!=null) throw failure;
    }
    public void resend(String email,String ip) {
        // Apply the same limits before looking up ANY account, including unknown/Google/active emails.
        limits.resend(email,ip);
        Delivery delivery=tx.execute(status -> {
            User user=lockedUsers.findByEmailForUpdate(email).orElse(null);
            if(user==null || !eligible(user)) return null;
            var latest=otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(email,VERIFY_EMAIL).orElse(null);
            // After process restart, DB time still enforces cooldown, without disclosing account state.
            if(latest!=null && latest.getCreatedAt().plusSeconds(60).isAfter(now())) return null;
            return createChallenge(email);
        });
        if(delivery!=null) deliver(delivery); // Always return the same accepted response, including SMTP failure.
    }
    private Delivery createChallenge(String email) {
        LocalDateTime instant=now();
        OtpToken previous=otps.findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(email,VERIFY_EMAIL).orElse(null);
        String code=codec.generate();
        while(previous!=null && codec.matches(previous.getCodeHash(),email,VERIFY_EMAIL,code)) code=codec.generate();
        otps.consumeOpenVerification(email,VERIFY_EMAIL,instant);
        OtpToken otp=new OtpToken();otp.setEmail(email);otp.setPurpose(VERIFY_EMAIL);
        otp.setCodeHash(codec.hash(email,VERIFY_EMAIL,code));otp.setCreatedAt(instant);
        otp.setExpiresAt(instant.plusMinutes(5));otps.saveAndFlush(otp);
        return new Delivery(email,code);
    }
    private boolean deliver(Delivery delivery) {
        try { emails.send(delivery.email,delivery.code);return true; }
        catch(MailException ex) { log.warn("Verification email delivery unavailable");return false; }
    }
    private LocalDateTime now(){return LocalDateTime.ofInstant(clock.instant(),ZoneOffset.UTC);}
    private boolean eligible(User user){return user.getAuthProvider()==User.AuthProvider.LOCAL && user.getStatus()==User.UserStatus.PENDING_VERIFICATION;}
    private AuthFlowException duplicate(){return new AuthFlowException(409,"EMAIL_ALREADY_REGISTERED","Email đã được đăng ký. Nếu chưa xác minh, hãy yêu cầu gửi lại mã.");}
    private AuthFlowException invalidOtp(){return new AuthFlowException(400,"OTP_INVALID_OR_EXPIRED","Mã xác minh không hợp lệ hoặc đã hết hạn.");}
    private AuthFlowException exhausted(){return new AuthFlowException(429,"OTP_ATTEMPTS_EXCEEDED","Đã vượt số lần thử. Vui lòng yêu cầu mã mới.");}
}
