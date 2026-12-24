package com.cafora.backend.dto;

import com.cafora.backend.entity.EntityStatus;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;

public record FranchiseUpsertRequest(
        @NotBlank @Size(min = 2, max = 120) String name,
        @NotBlank @Pattern(regexp = "^[A-Za-z0-9_-]{2,40}$") @JsonProperty("franchise_code") String franchiseCode,
        @JsonProperty("logo_url") String logoUrl,
        @JsonProperty("contact_name") String contactName,
        @Email @JsonProperty("contact_email") String contactEmail,
        @JsonProperty("contact_phone") String contactPhone,
        String address,
        @NotNull @JsonProperty("model_id") UUID modelId,
        EntityStatus status,
        @JsonProperty("feature_overrides") Map<String, Boolean> featureOverrides,
        @JsonProperty("branding_config") Map<String, Object> brandingConfig
) {}
