package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record CafeDto(
        UUID id,
        @JsonProperty("franchise_id") UUID franchiseId,
        String name,
        @JsonProperty("cafe_code") String cafeCode,
        @JsonProperty("public_code") String publicCode,
        @JsonProperty("logo_url") String logoUrl,
        String address,
        @JsonProperty("contact_number") String contactNumber,
        @JsonProperty("whatsapp_number") String whatsappNumber,
        @JsonProperty("opening_hours") String openingHours,
        String timezone,
        String status,
        @JsonProperty("feature_config") Map<String, Object> featureConfig,
        @JsonProperty("cafe_settings") SettingsSummary cafeSettings,
        @JsonProperty("admin_members") List<CafeAdminSummary> adminMembers,
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("updated_at") Instant updatedAt
) {
    public record SettingsSummary(
            @JsonProperty("primary_color") String primaryColor,
            @JsonProperty("accent_color") String accentColor,
            @JsonProperty("highlight_color") String highlightColor,
            String tagline,
            @JsonProperty("qr_card_config") Map<String, Object> qrCardConfig
    ) {}

    public record CafeAdminSummary(
            @JsonProperty("user_id") UUID userId,
            String email,
            @JsonProperty("full_name") String fullName,
            String role,
            @JsonProperty("is_active") boolean isActive
    ) {}
}
