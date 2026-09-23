package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.RegisterRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.*;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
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
    private final OtpChallenges challenges;
    private final PasswordEncoder passwords;
    private final VerificationEmailSender emails;
    private final AuthRateLimiter limits;
    private final Clock clock;
    private final TransactionTemplate tx;
    // Deliberately not a record: never generate a toString containing the plaintext OTP.
    private static final class Delivery {
        final String email; final String code; final String customerName;
        Delivery(String email,String code,String customerName){this.email=email;this.code=code;this.customerName=customerName;}
    }
    public RegistrationService(UserRepository users,AuthUserRepository lockedUsers,OtpTokenRepository otps,
            PasswordEncoder passwords,VerificationOtpCodec codec,VerificationEmailSender emails,
            AuthRateLimiter limits,Clock clock,PlatformTransactionManager manager) {
        this.users=users;this.lockedUsers=lockedUsers;this.challenges=new OtpChallenges(otps,codec,clock);this.passwords=passwords;
        this.emails=emails;this.limits=limits;this.clock=clock;this.tx=new TransactionTemplate(manager);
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
                return createChallenge(user.getEmail(),user.getFullName());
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
            if(user==null) return challenges.invalid();
            OtpToken otp=challenges.latest(email,VERIFY_EMAIL);
            AuthFlowException otpFailure=challenges.validate(otp,email,VERIFY_EMAIL,code);
            if(otpFailure!=null) return otpFailure;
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
            // Persisted cooldown survives restarts without disclosing account state.
            if(challenges.coolingDown(email,VERIFY_EMAIL)) return null;
            return createChallenge(email,user.getFullName());
        });
        if(delivery!=null) deliver(delivery); // Always return the same accepted response, including SMTP failure.
    }
    private Delivery createChallenge(String email,String customerName) {
        return new Delivery(email,challenges.issue(email,VERIFY_EMAIL),customerName);
    }
    private boolean deliver(Delivery delivery) {
        try { emails.send(delivery.email,delivery.code,VERIFY_EMAIL,delivery.customerName);return true; }
        catch(MailException ex) {
            // Keep provider messages out of logs because they can contain addresses or SMTP details.
            log.warn("Verification email delivery unavailable ({})",failureTypes(ex));
            return false;
        }
    }
    private String failureTypes(Throwable failure) {
        StringBuilder types=new StringBuilder();
        appendFailureTypes(types,failure);
        if(failure instanceof MailSendException send) {
            for(Exception nested:send.getMessageExceptions()) {
                if(types.length()>=160) break;
                types.append(" | ");appendFailureTypes(types,nested);
            }
        }
        return types.toString();
    }
    private void appendFailureTypes(StringBuilder types,Throwable failure) {
        for(Throwable current=failure;current!=null && types.length()<160;current=current.getCause()) {
            if(!types.isEmpty() && types.charAt(types.length()-1)!=' ') types.append(" <- ");
            types.append(current.getClass().getSimpleName());
        }
    }
    private LocalDateTime now(){return LocalDateTime.ofInstant(clock.instant(),ZoneOffset.UTC);}
    private boolean eligible(User user){return user.getAuthProvider()==User.AuthProvider.LOCAL && user.getStatus()==User.UserStatus.PENDING_VERIFICATION;}
    private AuthFlowException duplicate(){return new AuthFlowException(409,"EMAIL_ALREADY_REGISTERED","Email đã được đăng ký. Nếu chưa xác minh, hãy yêu cầu gửi lại mã.");}
}
