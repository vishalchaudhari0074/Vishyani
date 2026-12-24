package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record FeatureModuleDto(
        @JsonProperty("module_key") String moduleKey,
        String name,
        String description,
        String category,
        @JsonProperty("is_globally_enabled") boolean isGloballyEnabled,
        @JsonProperty("sort_order") int sortOrder
) {}
