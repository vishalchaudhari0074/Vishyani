package com.cafora.backend.controller;

import com.cafora.backend.dto.CafeDto;
import com.cafora.backend.dto.CafeUpsertRequest;
import com.cafora.backend.dto.FranchiseAnalyticsDto;
import com.cafora.backend.dto.FranchiseBrandingUpdateRequest;
import com.cafora.backend.dto.UpdateStatusRequest;
import com.cafora.backend.service.FranchiseService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/franchises/{franchiseId}")
@PreAuthorize("@tenantAuth.canAccessFranchise(#franchiseId)")
@Tag(name = "Franchise Admin", description = "Level 2 franchise analytics, cafes, and theme inheritance")
public class FranchiseController {

    private final FranchiseService franchiseService;

    public FranchiseController(FranchiseService franchiseService) {
        this.franchiseService = franchiseService;
    }

    @GetMapping("/analytics")
    public FranchiseAnalyticsDto analytics(
            @PathVariable UUID franchiseId,
            @RequestParam(defaultValue = "30") int days
    ) {
        return franchiseService.getAnalytics(franchiseId, days);
    }

    @GetMapping("/cafes")
    public List<CafeDto> listCafes(@PathVariable UUID franchiseId) {
        return franchiseService.listCafes(franchiseId);
    }

    @PostMapping("/cafes")
    public ResponseEntity<CafeDto> createCafe(
            @PathVariable UUID franchiseId,
            @Valid @RequestBody CafeUpsertRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(franchiseService.saveCafe(franchiseId, null, request));
    }

    @PutMapping("/cafes/{cafeId}")
    public CafeDto updateCafe(
            @PathVariable UUID franchiseId,
            @PathVariable UUID cafeId,
            @Valid @RequestBody CafeUpsertRequest request
    ) {
        return franchiseService.saveCafe(franchiseId, cafeId, request);
    }

    @PatchMapping("/cafes/{cafeId}/status")
    public CafeDto updateCafeStatus(
            @PathVariable UUID franchiseId,
            @PathVariable UUID cafeId,
            @Valid @RequestBody UpdateStatusRequest request
    ) {
        return franchiseService.updateCafeStatus(franchiseId, cafeId, request.status());
    }

    @PutMapping("/branding")
    public Map<String, Object> updateBranding(
            @PathVariable UUID franchiseId,
            @Valid @RequestBody FranchiseBrandingUpdateRequest request
    ) {
        return franchiseService.updateBranding(franchiseId, request);
    }
}
