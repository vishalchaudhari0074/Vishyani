package com.cafora.backend.validation;

import com.cafora.backend.util.PhoneUtils;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class IndianPhoneValidator implements ConstraintValidator<ValidIndianPhone, String> {
    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) return true;
        return PhoneUtils.normalizeIndianPhone(value) != null;
    }
}
