package com.cafora.backend.service;

import com.cafora.backend.dto.ProvisionUserRequest;
import com.cafora.backend.dto.ProvisionUserResponse;
import com.cafora.backend.dto.StaffMemberDto;
import com.cafora.backend.dto.UpdateStaffPermissionsRequest;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.FranchiseMemberEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ForbiddenException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.repository.UserRoleRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.security.TenantPrincipal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Replaces Supabase Edge Function admin-provision-user with strict hierarchical
 * authorization and cross-tenant hijacking / global-suspend protections.
 */
@Service
public class UserProvisioningService {

    private static final Map<String, Object> CAFE_ADMIN_DEFAULT_PERMS = Map.of(
            "orders", true, "menu", true, "tables", true, "qr", true,
            "rewards", true, "reports", true, "settings", true, "staff", true
    );
    private static final Map<String, Object> STAFF_DEFAULT_PERMS = Map.of(
            "orders", true, "menu", false, "tables", true, "qr", false,
            "rewards", false, "reports", false, "settings", false, "staff", false
    );

    private final SupabaseAdminAuthClient adminAuthClient;
    private final ProfileRepository profileRepository;
    private final UserRoleRepository userRoleRepository;
    private final FranchiseMemberRepository franchiseMemberRepository;
    private final CafeRepository cafeRepository;
    private final CafeMemberRepository cafeMemberRepository;
    private final TenantAuthorizationService tenantAuth;
    private final ActivityLogService activityLogService;

    public UserProvisioningService(
            SupabaseAdminAuthClient adminAuthClient,
            ProfileRepository profileRepository,
            UserRoleRepository userRoleRepository,
            FranchiseMemberRepository franchiseMemberRepository,
            CafeRepository cafeRepository,
            CafeMemberRepository cafeMemberRepository,
            TenantAuthorizationService tenantAuth,
            ActivityLogService activityLogService
    ) {
        this.adminAuthClient = adminAuthClient;
        this.profileRepository = profileRepository;
        this.userRoleRepository = userRoleRepository;
        this.franchiseMemberRepository = franchiseMemberRepository;
        this.cafeRepository = cafeRepository;
        this.cafeMemberRepository = cafeMemberRepository;
        this.tenantAuth = tenantAuth;
        this.activityLogService = activityLogService;
    }

    @Transactional
    public ProvisionUserResponse provision(ProvisionUserRequest req) {
        TenantPrincipal caller = tenantAuth.currentPrincipal()
                .orElseThrow(() -> new ForbiddenException("Authenticated caller required."));
        String action = req.action().trim().toLowerCase();

        return switch (action) {
            case "create_franchise_admin", "create_cafe_admin", "create_staff" -> handleCreate(caller, action, req);
            case "reset_user_password" -> handlePasswordReset(caller, req);
            case "set_user_active" -> handleSetActive(caller, req);
            case "trigger_password_reset_email" -> handleTriggerRecoveryEmail(caller, req);
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_ACTION", "Unsupported provisioning action.");
        };
    }

    private ProvisionUserResponse handleCreate(TenantPrincipal caller, String action, ProvisionUserRequest req) {
        String email = req.email() == null ? "" : req.email().trim().toLowerCase();
        if (email.isBlank() || !email.contains("@")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "Valid email is required.");
        }
        if (req.password() == null || req.password().length() < 8) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", "Password must be at least 8 characters.");
        }

        boolean isMaster = caller.masterAdmin();
        UUID franchiseId = req.franchiseId();
        UUID cafeId = req.cafeId();
        AppRole actorRole = isMaster ? AppRole.master_admin : AppRole.cafe_admin;

        if ("create_franchise_admin".equals(action)) {
            if (!isMaster) throw new ForbiddenException("Only Master Admin can assign Franchise Admins.");
            if (franchiseId == null) throw new ApiException(HttpStatus.BAD_REQUEST, "MISSING_FRANCHISE", "franchiseId is required.");
        } else if ("create_cafe_admin".equals(action)) {
            if (cafeId == null) throw new ApiException(HttpStatus.BAD_REQUEST, "MISSING_CAFE", "cafeId is required.");
            CafeEntity cafe = cafeRepository.findById(cafeId)
                    .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
            if (!tenantAuth.canAccessFranchise(cafe.getFranchiseId())) {
                throw new ForbiddenException("Permission denied for this cafe.");
            }
            franchiseId = cafe.getFranchiseId();
            if (!isMaster) actorRole = AppRole.franchise_admin;
        } else {
            if (cafeId == null) throw new ApiException(HttpStatus.BAD_REQUEST, "MISSING_CAFE", "cafeId is required.");
            CafeEntity cafe = cafeRepository.findById(cafeId)
                    .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
            if (!tenantAuth.hasCafePermission(cafeId, "staff")) {
                throw new ForbiddenException("Permission denied to manage staff for this cafe.");
            }
            franchiseId = cafe.getFranchiseId();
            if (!isMaster && tenantAuth.isFranchiseAdmin(franchiseId)) actorRole = AppRole.franchise_admin;
        }

        Optional<UUID> existingId = adminAuthClient.findUserIdByEmail(email);
        boolean reused = existingId.isPresent();
        UUID targetUserId;

        if (reused) {
            targetUserId = existingId.get();
            assertSafeToReuseExistingUser(isMaster, targetUserId, franchiseId);
        } else {
            String fullName = req.fullName() != null && !req.fullName().isBlank()
                    ? req.fullName().trim()
                    : email.split("@")[0];
            targetUserId = adminAuthClient.createUser(email, req.password(), fullName);

            ProfileEntity profile = new ProfileEntity();
            profile.setId(targetUserId);
            profile.setEmail(email);
            profile.setFullName(fullName);
            profile.setPhone(req.phone() == null || req.phone().isBlank() ? null : req.phone().trim());
            profile.setActive(true);
            profileRepository.save(profile);
        }

        if ("create_franchise_admin".equals(action)) {
            FranchiseMemberEntity fm = franchiseMemberRepository
                    .findByFranchiseIdAndUserId(franchiseId, targetUserId)
                    .orElseGet(FranchiseMemberEntity::new);
            fm.setFranchiseId(franchiseId);
            fm.setUserId(targetUserId);
            fm.setRole(AppRole.franchise_admin);
            fm.setActive(true);
            fm.setAssignedBy(caller.userId());
            franchiseMemberRepository.save(fm);
        } else {
            AppRole memberRole = "create_cafe_admin".equals(action) ? AppRole.cafe_admin : AppRole.staff;
            CafeMemberEntity cm = cafeMemberRepository
                    .findByCafeIdAndUserId(cafeId, targetUserId)
                    .orElseGet(CafeMemberEntity::new);
            cm.setFranchiseId(franchiseId);
            cm.setCafeId(cafeId);
            cm.setUserId(targetUserId);
            cm.setRole(memberRole);
            cm.setPermissions(memberRole == AppRole.cafe_admin
                    ? new LinkedHashMap<>(CAFE_ADMIN_DEFAULT_PERMS)
                    : req.permissions() != null
                            ? new LinkedHashMap<>(req.permissions())
                            : new LinkedHashMap<>(STAFF_DEFAULT_PERMS));
            cm.setActive(true);
            cm.setAssignedBy(caller.userId());
            cafeMemberRepository.save(cm);
        }

        activityLogService.record(
                caller.userId(), caller.email(), actorRole, franchiseId, cafeId,
                action.toUpperCase(), "profiles", targetUserId.toString(),
                Map.of("target_email", email, "reused_existing", reused)
        );
        return new ProvisionUserResponse(true, targetUserId, email, null);
    }

    private void assertSafeToReuseExistingUser(boolean isMaster, UUID targetUserId, UUID franchiseId) {
        if (isMaster) return;

        if (userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(targetUserId, AppRole.master_admin)) {
            throw new ForbiddenException("Cannot assign a platform administrator account.");
        }

        ProfileEntity prof = profileRepository.findById(targetUserId).orElse(null);
        if (prof != null && !prof.isActive()) {
            throw new ForbiddenException("This account is suspended. Contact a Master Admin to reactivate it.");
        }

        boolean otherFran = franchiseMemberRepository.findByUserIdAndIsActiveTrue(targetUserId)
                .stream().anyMatch(m -> !m.getFranchiseId().equals(franchiseId));
        boolean otherCafe = cafeMemberRepository.findByUserIdAndIsActiveTrue(targetUserId)
                .stream().anyMatch(m -> !m.getFranchiseId().equals(franchiseId));
        if (otherFran || otherCafe) {
            throw new ApiException(HttpStatus.CONFLICT, "CROSS_TENANT_USER", "This email already belongs to another franchise organization.");
        }
    }

    private ProvisionUserResponse handlePasswordReset(TenantPrincipal caller, ProvisionUserRequest req) {
        if (req.targetUserId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "MISSING_TARGET_USER", "targetUserId is required.");
        }
        if (req.password() == null || req.password().length() < 8) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", "New password must be at least 8 characters.");
        }
        AppRole actorRole = assertCanManageTargetUser(caller, req.targetUserId(), req.franchiseId(), req.cafeId());
        adminAuthClient.updatePassword(req.targetUserId(), req.password());
        activityLogService.record(
                caller.userId(), caller.email(), actorRole, req.franchiseId(), req.cafeId(),
                "RESET_USER_PASSWORD", "profiles", req.targetUserId().toString(), Map.of()
        );
        return new ProvisionUserResponse(true, req.targetUserId(), null, "Password updated.");
    }

    private ProvisionUserResponse handleSetActive(TenantPrincipal caller, ProvisionUserRequest req) {
        if (req.targetUserId() == null || req.isActive() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "targetUserId and isActive are required.");
        }
        AppRole actorRole = assertCanManageTargetUser(caller, req.targetUserId(), req.franchiseId(), req.cafeId());
        ProfileEntity profile = profileRepository.findById(req.targetUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User profile not found."));
        profile.setActive(req.isActive());
        profile.setSuspendedReason(req.isActive()
                ? null
                : (req.suspendedReason() != null && !req.suspendedReason().isBlank()
                        ? req.suspendedReason().trim()
                        : "Suspended by administrator"));
        profileRepository.save(profile);
        activityLogService.record(
                caller.userId(), caller.email(), actorRole, req.franchiseId(), req.cafeId(),
                "SET_USER_ACTIVE", "profiles", req.targetUserId().toString(), Map.of("isActive", req.isActive())
        );
        return new ProvisionUserResponse(true, req.targetUserId(), profile.getEmail(), null);
    }

    private ProvisionUserResponse handleTriggerRecoveryEmail(TenantPrincipal caller, ProvisionUserRequest req) {
        if (!caller.masterAdmin()) {
            throw new ForbiddenException("Only Master Admin can trigger password reset links directly.");
        }
        String email = req.email() == null ? "" : req.email().trim().toLowerCase();
        if (email.isBlank() || !email.contains("@")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "Valid email is required.");
        }
        adminAuthClient.sendPasswordResetEmail(email, req.redirectTo());
        return new ProvisionUserResponse(true, null, email, "Recovery email triggered.");
    }

    private AppRole assertCanManageTargetUser(TenantPrincipal caller, UUID targetUserId, UUID franchiseId, UUID cafeId) {
        if (caller.masterAdmin()) {
            return AppRole.master_admin;
        }
        if (userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(targetUserId, AppRole.master_admin)) {
            throw new ForbiddenException("Cannot modify a platform administrator account.");
        }

        AppRole actorRole = null;
        if (franchiseId != null && tenantAuth.isFranchiseAdmin(franchiseId)
                && cafeMemberRepository.existsByUserIdAndFranchiseId(targetUserId, franchiseId)) {
            actorRole = AppRole.franchise_admin;
        } else if (cafeId != null && tenantAuth.hasCafePermission(cafeId, "staff")
                && cafeMemberRepository.existsByUserIdAndCafeIdAndRole(targetUserId, cafeId, AppRole.staff)) {
            actorRole = AppRole.cafe_admin;
        }

        if (actorRole == null) {
            throw new ForbiddenException("Permission denied.");
        }

        boolean outsideScope = cafeMemberRepository.findByUserIdAndIsActiveTrue(targetUserId)
                .stream().anyMatch(m -> franchiseId != null ? !m.getFranchiseId().equals(franchiseId) : !m.getCafeId().equals(cafeId));
        if (outsideScope) {
            throw new ForbiddenException("This user belongs to multiple cafes/franchises. Deactivate their cafe membership instead.");
        }
        return actorRole;
    }

    @Transactional(readOnly = true)
    public List<StaffMemberDto> listCafeStaff(UUID cafeId) {
        return cafeMemberRepository.findByCafeIdOrderByCreatedAtAsc(cafeId).stream()
                .map(this::toStaffDto)
                .toList();
    }

    @Transactional
    public StaffMemberDto updateStaffPermissions(UUID cafeId, UUID memberId, UpdateStaffPermissionsRequest req) {
        CafeMemberEntity member = cafeMemberRepository.findByIdAndCafeId(memberId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff member not found."));
        member.setPermissions(new LinkedHashMap<>(req.permissions()));
        member.setActive(req.isActive());
        cafeMemberRepository.save(member);
        return toStaffDto(member);
    }

    @Transactional
    public void removeStaffMember(UUID cafeId, UUID memberId) {
        CafeMemberEntity member = cafeMemberRepository.findByIdAndCafeId(memberId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff member not found."));
        if (member.getRole() == AppRole.cafe_admin && !tenantAuth.isMasterAdmin() && !tenantAuth.isFranchiseAdmin(member.getFranchiseId())) {
            throw new ForbiddenException("Only Franchise Admin or Master Admin can remove a Cafe Admin.");
        }
        cafeMemberRepository.delete(member);
    }

    private StaffMemberDto toStaffDto(CafeMemberEntity cm) {
        ProfileEntity p = profileRepository.findById(cm.getUserId()).orElse(null);
        Map<String, Boolean> perms = new LinkedHashMap<>();
        if (cm.getPermissions() != null) {
            cm.getPermissions().forEach((k, v) -> perms.put(k, Boolean.TRUE.equals(v) || "true".equalsIgnoreCase(String.valueOf(v))));
        }
        return new StaffMemberDto(
                cm.getId(),
                cm.getUserId(),
                cm.getRole().name(),
                perms,
                cm.isActive(),
                cm.getCreatedAt(),
                p != null ? new StaffMemberDto.ProfileSummary(p.getId(), p.getEmail(), p.getFullName(), p.getPhone(), p.isActive()) : null
        );
    }
}
