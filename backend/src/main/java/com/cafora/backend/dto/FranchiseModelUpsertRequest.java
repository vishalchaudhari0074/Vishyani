package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;

public record FranchiseModelUpsertRequest(
        @NotBlank @Pattern(regexp = "^[a-z0-9_]{2,40}$") String code,
        @NotBlank @Size(min = 2, max = 100) String name,
        String description,
        @Min(1) @JsonProperty("max_cafes") int maxCafes,
        @Min(1) @JsonProperty("max_tables_per_cafe") int maxTablesPerCafe,
        Map<String, Boolean> enabledModules
) {}
