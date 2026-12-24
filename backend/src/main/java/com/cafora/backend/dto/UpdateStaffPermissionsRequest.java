package com.cafora.backend.dto;

import jakarta.validation.constraints.NotNull;
import java.util.Map;

public record UpdateStaffPermissionsRequest(
        @NotNull Map<String, Boolean> permissions,
        @NotNull Boolean isActive
) {}
