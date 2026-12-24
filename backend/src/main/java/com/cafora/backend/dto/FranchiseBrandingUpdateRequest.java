package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import java.util.Map;

public record FranchiseBrandingUpdateRequest(
        @NotNull @JsonProperty("branding_config") Map<String, Object> brandingConfig,
        @JsonProperty("logo_url") String logoUrl,
        @JsonProperty("apply_to_cafes") boolean applyToCafes
) {}
