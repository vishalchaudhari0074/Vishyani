package com.cafora.backend.controller;

import com.cafora.backend.dto.ActivityLogDto;
import com.cafora.backend.dto.CafeDetailsResponse;
import com.cafora.backend.dto.CafeSettingsUpdateRequest;
import com.cafora.backend.service.CafeSettingsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}")
@Tag(name = "Cafe Settings", description = "Level 3 cafe profile, theme, welcome screen, QR card settings, and audit logs")
public class CafeSettingsController {

    private final CafeSettingsService cafeSettingsService;

    public CafeSettingsController(CafeSettingsService cafeSettingsService) {
        this.cafeSettingsService = cafeSettingsService;
    }

    @GetMapping("/settings")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'settings')")
    @Operation(summary = "Get cafe profile, settings, and inherited franchise branding")
    public CafeDetailsResponse getSettings(@PathVariable UUID cafeId) {
        return cafeSettingsService.getDetails(cafeId);
    }

    @PutMapping("/settings")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'settings')")
    @Operation(summary = "Update cafe profile and settings with feature-module clamping and safe JSONB merge")
    public CafeDetailsResponse updateSettings(
            @PathVariable UUID cafeId,
            @Valid @RequestBody CafeSettingsUpdateRequest request
    ) {
        return cafeSettingsService.update(cafeId, request);
    }

    @PostMapping("/settings/welcome/restore-defaults")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'settings')")
    @Operation(summary = "Restore cafe welcome screen and theme defaults from franchise and platform settings")
    public CafeDetailsResponse restoreWelcomeDefaults(@PathVariable UUID cafeId) {
        return cafeSettingsService.restoreWelcomeDefaults(cafeId);
    }

    @GetMapping("/activity-logs")
    @PreAuthorize("@tenantAuth.isCafeAdmin(#cafeId)")
    @Operation(summary = "List cafe-scoped audit logs (Cafe Admin, Franchise Admin, or Master Admin only)")
    public List<ActivityLogDto> listActivityLogs(
            @PathVariable UUID cafeId,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return cafeSettingsService.listCafeActivityLogs(cafeId, limit);
    }
}
