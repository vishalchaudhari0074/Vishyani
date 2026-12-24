package com.cafora.backend.util;

import java.util.regex.Pattern;

public final class PhoneUtils {
    private static final Pattern INDIAN_MOBILE = Pattern.compile("^[6-9][0-9]{9}$");

    private PhoneUtils() {}

    /**
     * Normalizes an Indian mobile number (strips +91, leading 91 on 12-digit, or leading 0 on 11-digit).
     * Returns null when invalid.
     */
    public static String normalizeIndianPhone(String raw) {
        if (raw == null) return null;
        String clean = raw.replaceAll("[^0-9]", "");
        if (clean.length() == 12 && clean.startsWith("91")) {
            clean = clean.substring(2);
        } else if (clean.length() == 11 && clean.startsWith("0")) {
            clean = clean.substring(1);
        }
        return INDIAN_MOBILE.matcher(clean).matches() ? clean : null;
    }
}
