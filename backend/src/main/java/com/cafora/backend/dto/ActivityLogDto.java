package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record ActivityLogDto(
        UUID id,
        @JsonProperty("actor_email") String actorEmail,
        @JsonProperty("actor_role") String actorRole,
        @JsonProperty("franchise_id") UUID franchiseId,
        @JsonProperty("cafe_id") UUID cafeId,
        String action,
        @JsonProperty("entity_type") String entityType,
        @JsonProperty("entity_id") String entityId,
        Map<String, Object> details,
        @JsonProperty("created_at") Instant createdAt
) {}
