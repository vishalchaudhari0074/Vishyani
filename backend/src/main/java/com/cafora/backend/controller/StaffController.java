package com.cafora.backend.controller;

import com.cafora.backend.dto.StaffMemberDto;
import com.cafora.backend.dto.UpdateStaffPermissionsRequest;
import com.cafora.backend.service.UserProvisioningService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/staff")
@Tag(name = "Cafe Staff", description = "Manage cafe staff members and granular module permissions")
public class StaffController {

    private final UserProvisioningService provisioningService;

    public StaffController(UserProvisioningService provisioningService) {
        this.provisioningService = provisioningService;
    }

    @GetMapping
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'staff')")
    @Operation(summary = "List staff members assigned to a cafe")
    public List<StaffMemberDto> list(@PathVariable UUID cafeId) {
        return provisioningService.listCafeStaff(cafeId);
    }

    @PatchMapping("/{memberId}")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'staff')")
    @Operation(summary = "Update staff module permissions and active flag")
    public StaffMemberDto update(
            @PathVariable UUID cafeId,
            @PathVariable UUID memberId,
            @Valid @RequestBody UpdateStaffPermissionsRequest request
    ) {
        return provisioningService.updateStaffPermissions(cafeId, memberId, request);
    }

    @DeleteMapping("/{memberId}")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'staff')")
    @Operation(summary = "Remove a staff membership from a cafe without deleting other tenant access")
    public ResponseEntity<Void> remove(@PathVariable UUID cafeId, @PathVariable UUID memberId) {
        provisioningService.removeStaffMember(cafeId, memberId);
        return ResponseEntity.noContent().build();
    }
}
