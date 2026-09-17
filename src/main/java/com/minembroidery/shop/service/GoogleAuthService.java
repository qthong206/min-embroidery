package com.minembroidery.shop.service;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import com.minembroidery.shop.dto.EmailRequest;
import com.minembroidery.shop.dto.LoginResponse;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.AuthUserRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.AuthRateLimiter;
import com.minembroidery.shop.security.MvpJwtService;
import jakarta.validation.Validator;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.*;
import java.util.Locale;
import java.util.Map;

@Service @Profile("auth-mvp")
public class GoogleAuthService {
    private final UserRepository users;
    private final AuthUserRepository lockedUsers;
    private final MvpJwtService jwt;
    private final AuthRateLimiter limits;
    private final Validator validator;
    private final Clock clock;
    private final TransactionTemplate tx;
    public GoogleAuthService(UserRepository users, AuthUserRepository lockedUsers, MvpJwtService jwt,
            AuthRateLimiter limits, Validator validator, Clock clock, PlatformTransactionManager manager) {
        this.users=users;this.lockedUsers=lockedUsers;this.jwt=jwt;this.limits=limits;
        this.validator=validator;this.clock=clock;this.tx=new TransactionTemplate(manager);
    }
    public LoginResponse login(String idToken, String ip) throws FirebaseAuthException {
        limits.acquire("google-login-ip:"+ip,60,60);
        // true asks Firebase Admin to check revocation/disabled Firebase users as well as signature/expiry.
        FirebaseToken identity=FirebaseAuth.getInstance().verifyIdToken(idToken,true);
        Map<String,Object> claims=identity.getClaims();
        if (claims == null || !(claims.get("firebase") instanceof Map<?,?> firebase)
                || !"google.com".equals(firebase.get("sign_in_provider"))) {
            throw new AuthFlowException(403,"AUTH_PROVIDER_NOT_ALLOWED","Phương thức đăng nhập không được hỗ trợ.");
        }
        if (!identity.isEmailVerified()) {
            throw new AuthFlowException(403,"EMAIL_NOT_VERIFIED","Danh tính Google cần có email đã xác minh.");
        }
        EmailRequest emailRequest=new EmailRequest();emailRequest.setEmail(identity.getEmail());
        if (!validator.validate(emailRequest).isEmpty() || identity.getUid()==null
                || identity.getUid().isBlank() || identity.getUid().length()>128) {
            throw new AuthFlowException(401,"FIREBASE_TOKEN_INVALID","Thông tin đăng nhập Google không hợp lệ.");
        }
        String email=emailRequest.getEmail();
        User user;
        try { user=tx.execute(status -> resolve(identity,email)); }
        catch (DataIntegrityViolationException ex) {
            // Re-read after a concurrent signup won the UID/email unique constraint. Never link by email.
            user=tx.execute(status -> {
                User winner=lockedUsers.findByFirebaseUidForUpdate(identity.getUid()).orElse(null);
                if (winner!=null) return existing(winner,identity.getUid(),email);
                if (users.existsByEmail(email)) throw emailConflict();
                throw new AuthFlowException(409,"ACCOUNT_IDENTITY_REVIEW_REQUIRED","Cần kiểm tra lại thông tin tài khoản.");
            });
        }
        return new LoginResponse(jwt.issue(user),jwt.getTtlSeconds(),
                new LoginResponse.LoginUser(user.getId(),user.getFullName(),user.getEmail(),user.getRole().name()));
    }
    private User resolve(FirebaseToken identity,String email) {
        User user=lockedUsers.findByFirebaseUidForUpdate(identity.getUid()).orElse(null);
        if (user!=null) return existing(user,identity.getUid(),email);
        if (users.existsByEmail(email)) throw emailConflict();
        user=new User();user.setFirebaseUid(identity.getUid());user.setEmail(email);
        String name=identity.getName();
        user.setFullName(name==null || name.isBlank()?"Người dùng Google":name.trim().substring(0,Math.min(name.trim().length(),255)));
        String picture=identity.getPicture();
        if (picture!=null && picture.startsWith("https://") && picture.length()<=255) user.setAvatar(picture);
        user.setRole(User.Role.USER);user.setAuthProvider(User.AuthProvider.GOOGLE);
        user.setStatus(User.UserStatus.ACTIVE);user.setPasswordHash(null);user.setTokenVersion(0L);
        user.setEmailVerifiedAt(now());user.setCreatedAt(now());user.setUpdatedAt(now());
        return users.saveAndFlush(user);
    }
    private User existing(User user,String uid,String email) {
        if (!uid.equals(user.getFirebaseUid())) throw identityConflict(); // UID comparison must be case-sensitive.
        if (user.getStatus()==User.UserStatus.DISABLED) {
            throw new AuthFlowException(403,"ACCOUNT_DISABLED","Tài khoản đã bị vô hiệu hóa.");
        }
        if (user.getAuthProvider()!=User.AuthProvider.GOOGLE || user.getEmail()==null
                || !user.getEmail().trim().toLowerCase(Locale.ROOT).equals(email)) throw identityConflict();
        if (user.getStatus()==User.UserStatus.PENDING_VERIFICATION) user.setStatus(User.UserStatus.ACTIVE);
        if (user.getStatus()!=User.UserStatus.ACTIVE) throw identityConflict();
        if (user.getEmailVerifiedAt()==null) user.setEmailVerifiedAt(now());
        // No email/name/avatar overwrite, account linking, role change, password change or ID replacement.
        return user;
    }
    private LocalDateTime now(){return LocalDateTime.ofInstant(clock.instant(),ZoneOffset.UTC);}
    private AuthFlowException identityConflict(){return new AuthFlowException(409,"ACCOUNT_IDENTITY_REVIEW_REQUIRED","Cần kiểm tra lại thông tin tài khoản.");}
    private AuthFlowException emailConflict(){return new AuthFlowException(409,"ACCOUNT_EMAIL_CONFLICT","Không thể đăng nhập bằng danh tính này. Cần kiểm tra lại tài khoản.");}
}
