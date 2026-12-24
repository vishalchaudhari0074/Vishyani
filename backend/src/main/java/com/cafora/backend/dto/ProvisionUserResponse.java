package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProvisionUserResponse(
        boolean success,
        UUID userId,
        String email,
        String message
) {}
