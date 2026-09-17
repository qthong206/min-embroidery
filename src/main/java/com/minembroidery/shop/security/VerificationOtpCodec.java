package com.minembroidery.shop.security;
import com.minembroidery.shop.entity.OtpToken.OtpPurpose;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.HexFormat;
import java.util.Locale;
@Component @Profile("auth-mvp")
public class VerificationOtpCodec {
    private final byte[] key;
    private final SecureRandom random = new SecureRandom();
    public VerificationOtpCodec(@Value("${auth.otp.hmac-secret}") String secret) {
        key=secret.getBytes(StandardCharsets.UTF_8);
        if(key.length<32) throw new IllegalStateException("OTP HMAC secret must contain at least 32 bytes");
    }
    public String generate() { return String.format(Locale.ROOT,"%06d",random.nextInt(1_000_000)); }
    public String hash(String email, OtpPurpose purpose, String code) {
        try {
            Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(key,"HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal((email+"\n"+purpose.name()+"\n"+code).getBytes(StandardCharsets.UTF_8)));
        } catch(GeneralSecurityException ex) { throw new IllegalStateException("OTP hashing unavailable"); }
    }
    public boolean matches(String hash,String email,OtpPurpose purpose,String code) {
        return hash!=null && MessageDigest.isEqual(hash.getBytes(StandardCharsets.US_ASCII),
                hash(email,purpose,code).getBytes(StandardCharsets.US_ASCII));
    }
}
