package com.cafora.backend.security;

import java.util.Set;
import java.util.UUID;

public record TenantPrincipal(
        UUID userId,
        String email,
        boolean masterAdmin,
        Set<UUID> franchiseIds,
        Set<UUID> cafeIds
) {}
