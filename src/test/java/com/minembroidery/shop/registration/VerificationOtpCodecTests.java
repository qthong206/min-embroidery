package com.minembroidery.shop.registration;
import com.minembroidery.shop.security.VerificationOtpCodec;
import org.junit.jupiter.api.Test;
import static com.minembroidery.shop.entity.OtpToken.OtpPurpose.*;
import static org.assertj.core.api.Assertions.*;
class VerificationOtpCodecTests {
    @Test void hmacBindsEmailPurposeAndSecret() {
        var codec=new VerificationOtpCodec("TEST_ONLY_KEY_012345678901234567890123456789");
        String hash=codec.hash("one@example.test",VERIFY_EMAIL,"012345");
        assertThat(codec.matches(hash,"one@example.test",VERIFY_EMAIL,"012345")).isTrue();
        assertThat(codec.matches(hash,"two@example.test",VERIFY_EMAIL,"012345")).isFalse();
        assertThat(codec.matches(hash,"one@example.test",RESET_PASSWORD,"012345")).isFalse();
        assertThat(new VerificationOtpCodec("OTHER_TEST_KEY_012345678901234567890123456789")
                .matches(hash,"one@example.test",VERIFY_EMAIL,"012345")).isFalse();
        for(int i=0;i<100;i++)assertThat(codec.generate()).matches("[0-9]{6}");
    }
    @Test void missingOrWeakHmacKeyIsRejected() {
        assertThatThrownBy(()->new VerificationOtpCodec("short")).isInstanceOf(IllegalStateException.class);
    }
}
