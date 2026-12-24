package com.cafora.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

public final class MenuItemDtos {
    private MenuItemDtos() {}

    public record MenuItemDto(
            UUID id,
            UUID cafeId,
            UUID categoryId,
            String name,
            String description,
            BigDecimal price,
            boolean isVeg,
            boolean isAvailable,
            String imageUrl
    ) {}

    public record MenuItemUpsertRequest(
            @NotNull UUID categoryId,
            @NotBlank @Size(min = 2, max = 100) String name,
            @Size(max = 500) String description,
            @NotNull @DecimalMin(value = "0.01") BigDecimal price,
            Boolean isVeg,
            Boolean isAvailable,
            @Size(max = 1000) String imageUrl
    ) {}

    public record AvailabilityUpdateRequest(
            @NotNull Boolean isAvailable
    ) {}
}
