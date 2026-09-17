package com.minembroidery.shop.security;

import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class PasswordPolicyTests {
    @Test void enforcesApprovedMvpPolicyWithoutTrimming() {
        assertThat(PasswordPolicy.isValid("abcdefg1")).isTrue();
        assertThat(PasswordPolicy.isValid(" abcde1 ")).isTrue();
        assertThat(PasswordPolicy.isValid("abcde1")).isFalse();
        assertThat(PasswordPolicy.isValid("abcdefgh")).isFalse();
        assertThat(PasswordPolicy.isValid("12345678")).isFalse();
        assertThat(PasswordPolicy.isValid(null)).isFalse();
        assertThat(PasswordPolicy.isValid("abcdefg1\0")).isFalse();
    }
    @Test void bcryptLimitIsUtf8BytesNotCharacters() {
        assertThat(PasswordPolicy.isValid("a".repeat(71) + "1")).isTrue();
        assertThat(PasswordPolicy.isValid("a".repeat(72) + "1")).isFalse();
        assertThat(PasswordPolicy.isValid("ế".repeat(24) + "1")).isFalse();
    }
}
