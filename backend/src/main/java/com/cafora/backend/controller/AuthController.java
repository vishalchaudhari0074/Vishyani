package com.cafora.backend.controller;

import com.cafora.backend.dto.AuthContextResponse;
import com.cafora.backend.exception.UnauthorizedException;
import com.cafora.backend.security.TenantPrincipal;
import com.cafora.backend.service.AuthContextService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "Verified Supabase session and tenant membership context")
public class AuthController {

    private final AuthContextService authContextService;

    public AuthController(AuthContextService authContextService) {
        this.authContextService = authContextService;
    }

    @GetMapping("/me")
    @Operation(summary = "Resolve authenticated user's verified roles, memberships, feature flags, and branding")
    public AuthContextResponse me(Authentication authentication) {
        if (authentication == null || !(authentication.getDetails() instanceof TenantPrincipal principal)) {
            throw new UnauthorizedException("Valid authenticated session is required.");
        }
        return authContextService.buildAuthContext(principal.userId());
    }
}
