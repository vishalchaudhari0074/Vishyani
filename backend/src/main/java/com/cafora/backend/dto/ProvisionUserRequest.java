package com.cafora.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;

public record ProvisionUserRequest(
        @NotBlank String action,
        @Email String email,
        @Size(min = 8, max = 128) String password,
        @Size(max = 120) String fullName,
        @Size(max = 30) String phone,
        UUID franchiseId,
        UUID cafeId,
        UUID targetUserId,
        Boolean isActive,
        @Size(max = 300) String suspendedReason,
        Map<String, Boolean> permissions,
        @Size(max = 500) String redirectTo
) {}
