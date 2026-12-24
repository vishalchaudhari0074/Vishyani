package com.cafora.backend.dto;

import com.cafora.backend.entity.EntityStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateStatusRequest(@NotNull EntityStatus status) {}
