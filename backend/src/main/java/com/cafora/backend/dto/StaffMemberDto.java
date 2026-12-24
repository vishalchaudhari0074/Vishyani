package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record StaffMemberDto(
        UUID id,
        @JsonProperty("user_id") UUID userId,
        String role,
        Map<String, Boolean> permissions,
        @JsonProperty("is_active") boolean isActive,
        @JsonProperty("created_at") Instant createdAt,
        ProfileSummary profile
) {
    public record ProfileSummary(
            UUID id,
            String email,
            @JsonProperty("full_name") String fullName,
            String phone,
            @JsonProperty("is_active") boolean isActive
    ) {}
}
