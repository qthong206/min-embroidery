package com.minembroidery.shop.security;

import java.nio.charset.StandardCharsets;

/** Validation building block only; no credential endpoints are introduced in Step 2. */
public final class PasswordPolicy {
    private PasswordPolicy() { }

    public static boolean isValid(String password) {
        return password != null && password.indexOf('\0') < 0
                && password.codePointCount(0, password.length()) >= 8
                && password.getBytes(StandardCharsets.UTF_8).length <= 72
                && password.codePoints().anyMatch(Character::isLetter)
                && password.codePoints().anyMatch(Character::isDigit);
    }
}
