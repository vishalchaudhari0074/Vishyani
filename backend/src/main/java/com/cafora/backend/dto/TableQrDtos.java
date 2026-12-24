package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class TableQrDtos {
    private TableQrDtos() {}

    public record ActiveQrDto(
            UUID id,
            @JsonProperty("qr_token") String qrToken,
            int version,
            @JsonProperty("created_at") Instant createdAt
    ) {}

    public record CafeTableWithQrDto(
            UUID id,
            @JsonProperty("franchise_id") UUID franchiseId,
            @JsonProperty("cafe_id") UUID cafeId,
            @JsonProperty("table_number") int tableNumber,
            @JsonProperty("table_name") String tableName,
            int capacity,
            String status,
            @JsonProperty("is_active") boolean isActive,
            @JsonProperty("archived_at") Instant archivedAt,
            @JsonProperty("active_qr") ActiveQrDto activeQr,
            @JsonProperty("active_orders_count") long activeOrdersCount
    ) {}

    public record CreateTableRequest(
            @NotNull @Min(1) @Max(999) @JsonProperty("table_number") Integer tableNumber,
            @Size(max = 60) @JsonProperty("table_name") String tableName,
            @Min(1) @Max(100) Integer capacity
    ) {}

    public record UpdateTableRequest(
            @NotNull @Min(1) @Max(999) @JsonProperty("table_number") Integer tableNumber,
            @Size(max = 60) @JsonProperty("table_name") String tableName,
            @NotNull @Min(1) @Max(100) Integer capacity,
            @NotNull @JsonProperty("is_active") Boolean isActive
    ) {}

    public record CreateTableResponse(
            boolean success,
            UUID tableId,
            String qrToken,
            String error
    ) {}

    public record ArchiveTableResponse(
            boolean success,
            boolean requiresConfirmation,
            long activeOrderCount,
            String error
    ) {}

    public record RegenerateQrResponse(
            boolean success,
            UUID qrId,
            String qrToken,
            int version,
            String error
    ) {}
}
