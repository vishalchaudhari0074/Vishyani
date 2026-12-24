package com.cafora.backend.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class PhoneUtilsTest {

    @Test
    void normalizesValidIndianNumbers() {
        assertEquals("9876543210", PhoneUtils.normalizeIndianPhone("9876543210"));
        assertEquals("9876543210", PhoneUtils.normalizeIndianPhone("+91 98765-43210"));
        assertEquals("9876543210", PhoneUtils.normalizeIndianPhone("09876543210"));
        assertEquals("6123456789", PhoneUtils.normalizeIndianPhone("916123456789"));
    }

    @Test
    void rejectsInvalidNumbers() {
        assertNull(PhoneUtils.normalizeIndianPhone(null));
        assertNull(PhoneUtils.normalizeIndianPhone(""));
        assertNull(PhoneUtils.normalizeIndianPhone("5123456789"));
        assertNull(PhoneUtils.normalizeIndianPhone("12345"));
    }
}
