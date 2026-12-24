package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record FranchiseDto(
        UUID id,
        String name,
        @JsonProperty("franchise_code") String franchiseCode,
        @JsonProperty("logo_url") String logoUrl,
        @JsonProperty("contact_name") String contactName,
        @JsonProperty("contact_email") String contactEmail,
        @JsonProperty("contact_phone") String contactPhone,
        String address,
        @JsonProperty("model_id") UUID modelId,
        String status,
        @JsonProperty("feature_overrides") Map<String, Object> featureOverrides,
        @JsonProperty("branding_config") Map<String, Object> brandingConfig,
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("updated_at") Instant updatedAt,
        @JsonProperty("franchise_models") ModelSummary model,
        @JsonProperty("cafe_count") long cafeCount,
        @JsonProperty("admin_emails") List<AdminSummary> admins
) {
    public record ModelSummary(
            UUID id,
            String name,
            String code,
            @JsonProperty("max_cafes") int maxCafes,
            @JsonProperty("max_tables_per_cafe") int maxTablesPerCafe
    ) {}

    public record AdminSummary(
            @JsonProperty("user_id") UUID userId,
            String email,
            @JsonProperty("full_name") String fullName,
            @JsonProperty("is_active") boolean isActive
    ) {}
}
