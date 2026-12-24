package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.UUID;

public record FranchiseModelDto(
        UUID id,
        String code,
        String name,
        String description,
        @JsonProperty("max_cafes") int maxCafes,
        @JsonProperty("max_tables_per_cafe") int maxTablesPerCafe,
        @JsonProperty("is_active") boolean isActive,
        @JsonProperty("is_system") boolean isSystem,
        @JsonProperty("sort_order") int sortOrder,
        @JsonProperty("plan_features") List<PlanFeatureFlag> planFeatures
) {
    public record PlanFeatureFlag(
            @JsonProperty("module_key") String moduleKey,
            @JsonProperty("is_enabled") boolean isEnabled
    ) {}
}
