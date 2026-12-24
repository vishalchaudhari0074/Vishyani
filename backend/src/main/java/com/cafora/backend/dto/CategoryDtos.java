package com.cafora.backend.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public final class CategoryDtos {
    private CategoryDtos() {}

    public record CategoryDto(
            UUID id,
            UUID cafeId,
            String name,
            String icon,
            int sortOrder
    ) {}

    public record CategoryUpsertRequest(
            @NotBlank @Size(min = 2, max = 60) String name,
            @Size(max = 16) String icon,
            @Min(0) Integer sortOrder
    ) {}
}
