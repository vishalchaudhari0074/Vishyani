package com.cafora.backend.controller;

import com.cafora.backend.dto.ProvisionUserRequest;
import com.cafora.backend.dto.ProvisionUserResponse;
import com.cafora.backend.service.UserProvisioningService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/provisioning")
@Tag(name = "User Provisioning", description = "Replaces admin-provision-user Edge Function with hierarchical RBAC")
public class UserProvisioningController {

    private final UserProvisioningService provisioningService;

    public UserProvisioningController(UserProvisioningService provisioningService) {
        this.provisioningService = provisioningService;
    }

    @PostMapping
    @Operation(summary = "Create admins/staff, reset passwords, suspend/reactivate accounts, or trigger recovery emails")
    public ProvisionUserResponse provision(@Valid @RequestBody ProvisionUserRequest request) {
        return provisioningService.provision(request);
    }
}
