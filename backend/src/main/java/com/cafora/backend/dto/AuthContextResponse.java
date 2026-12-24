package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Mirrors the JSON contract of PostgreSQL get_my_auth_context() RPC so the
 * React frontend can migrate cleanly with zero breaking contract changes.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthContextResponse(
        boolean authenticated,
        Boolean suspended,
        String error,
        UserProfileDto user,
        @JsonProperty("primary_role") String primaryRole,
        @JsonProperty("is_master_admin") Boolean isMasterAdmin,
        List<FranchiseMembershipDto> franchises,
        List<CafeMembershipDto> cafes
) {
    public record UserProfileDto(
            UUID id,
            String email,
            @JsonProperty("full_name") String fullName,
            String phone
    ) {}

    public record FranchiseMembershipDto(
            @JsonProperty("franchise_id") UUID franchiseId,
            String name,
            @JsonProperty("franchise_code") String franchiseCode,
            @JsonProperty("logo_url") String logoUrl,
            String status,
            @JsonProperty("branding_config") Map<String, Object> brandingConfig,
            @JsonProperty("model_id") UUID modelId,
            @JsonProperty("model_name") String modelName,
            @JsonProperty("model_code") String modelCode,
            @JsonProperty("max_cafes") int maxCafes,
            @JsonProperty("max_tables_per_cafe") int maxTablesPerCafe,
            String role,
            Map<String, Boolean> features
    ) {}

    public record CafeMembershipDto(
            @JsonProperty("cafe_id") UUID cafeId,
            @JsonProperty("franchise_id") UUID franchiseId,
            @JsonProperty("franchise_name") String franchiseName,
            @JsonProperty("franchise_status") String franchiseStatus,
            String name,
            @JsonProperty("cafe_code") String cafeCode,
            @JsonProperty("public_code") String publicCode,
            @JsonProperty("logo_url") String logoUrl,
            @JsonProperty("whatsapp_number") String whatsappNumber,
            @JsonProperty("opening_hours") String openingHours,
            String timezone,
            String status,
            @JsonProperty("branding_config") Map<String, Object> brandingConfig,
            String role,
            Map<String, Boolean> permissions,
            @JsonProperty("max_tables") int maxTables,
            Map<String, Boolean> features
    ) {}
}
