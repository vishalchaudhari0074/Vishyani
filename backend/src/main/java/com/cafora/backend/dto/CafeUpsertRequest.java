package com.cafora.backend.dto;

import com.cafora.backend.entity.EntityStatus;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;

public record CafeUpsertRequest(
        @NotBlank @Size(min = 2, max = 120) String name,
        @NotBlank @Pattern(regexp = "^[A-Za-z0-9_-]{2,40}$") @JsonProperty("cafe_code") String cafeCode,
        @NotBlank @Pattern(regexp = "^[a-z0-9-]{2,60}$") @JsonProperty("public_code") String publicCode,
        @JsonProperty("logo_url") String logoUrl,
        String address,
        @JsonProperty("contact_number") String contactNumber,
        @JsonProperty("whatsapp_number") String whatsappNumber,
        @JsonProperty("opening_hours") String openingHours,
        String timezone,
        EntityStatus status,
        @JsonProperty("feature_config") Map<String, Boolean> featureConfig,
        Map<String, Object> branding
) {}
