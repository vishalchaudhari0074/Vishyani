package com.cafora.backend.controller;

import com.cafora.backend.dto.ActivityLogDto;
import com.cafora.backend.dto.FeatureModuleDto;
import com.cafora.backend.dto.FranchiseDto;
import com.cafora.backend.dto.FranchiseModelDto;
import com.cafora.backend.dto.FranchiseModelUpsertRequest;
import com.cafora.backend.dto.FranchiseUpsertRequest;
import com.cafora.backend.dto.MasterAnalyticsDto;
import com.cafora.backend.dto.PlatformWelcomeSettingsDto;
import com.cafora.backend.dto.UpdateStatusRequest;
import com.cafora.backend.service.MasterService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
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
@RequestMapping("/api/v1/master")
@PreAuthorize("@tenantAuth.isMasterAdmin()")
@Tag(name = "Master Admin", description = "Level 1 platform controls, franchises, plan models, and global welcome policies")
public class MasterController {

    private final MasterService masterService;

    public MasterController(MasterService masterService) {
        this.masterService = masterService;
    }

    @GetMapping("/analytics")
    @Operation(summary = "Platform-wide non-PII aggregated analytics")
    public MasterAnalyticsDto analytics() {
        return masterService.getAnalytics();
    }

    @GetMapping("/franchises")
    public List<FranchiseDto> listFranchises() {
        return masterService.listFranchises();
    }

    @PostMapping("/franchises")
    public ResponseEntity<FranchiseDto> createFranchise(@Valid @RequestBody FranchiseUpsertRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(masterService.saveFranchise(null, request));
    }

    @PutMapping("/franchises/{franchiseId}")
    public FranchiseDto updateFranchise(@PathVariable UUID franchiseId, @Valid @RequestBody FranchiseUpsertRequest request) {
        return masterService.saveFranchise(franchiseId, request);
    }

    @PatchMapping("/franchises/{franchiseId}/status")
    public FranchiseDto updateFranchiseStatus(@PathVariable UUID franchiseId, @Valid @RequestBody UpdateStatusRequest request) {
        return masterService.updateFranchiseStatus(franchiseId, request.status());
    }

    @GetMapping("/modules")
    public List<FeatureModuleDto> listModules() {
        return masterService.listFeatureModules();
    }

    @PatchMapping("/modules/{moduleKey}")
    public FeatureModuleDto toggleModule(@PathVariable String moduleKey, @RequestBody Map<String, Boolean> body) {
        boolean enabled = Boolean.TRUE.equals(body.get("is_globally_enabled"));
        return masterService.toggleGlobalFeatureModule(moduleKey, enabled);
    }

    @GetMapping("/models")
    public List<FranchiseModelDto> listModels() {
        return masterService.listModels();
    }

    @PostMapping("/models")
    public ResponseEntity<FranchiseModelDto> createModel(@Valid @RequestBody FranchiseModelUpsertRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(masterService.saveModel(null, request));
    }

    @PutMapping("/models/{modelId}")
    public FranchiseModelDto updateModel(@PathVariable UUID modelId, @Valid @RequestBody FranchiseModelUpsertRequest request) {
        return masterService.saveModel(modelId, request);
    }

    @DeleteMapping("/models/{modelId}")
    public ResponseEntity<Void> deleteModel(@PathVariable UUID modelId) {
        masterService.deleteModel(modelId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/welcome-settings")
    public PlatformWelcomeSettingsDto getWelcomeSettings() {
        return masterService.getWelcomeSettings();
    }

    @PutMapping("/welcome-settings")
    public PlatformWelcomeSettingsDto saveWelcomeSettings(@Valid @RequestBody PlatformWelcomeSettingsDto dto) {
        return masterService.saveWelcomeSettings(dto);
    }

    @GetMapping("/activity-logs")
    public List<ActivityLogDto> activityLogs(@RequestParam(defaultValue = "50") int limit) {
        return masterService.listActivityLogs(limit);
    }
}
