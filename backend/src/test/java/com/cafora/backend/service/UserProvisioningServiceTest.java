package com.cafora.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.cafora.backend.dto.ProvisionUserRequest;
import com.cafora.backend.dto.ProvisionUserResponse;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.FranchiseMemberEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ForbiddenException;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.repository.UserRoleRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.security.TenantPrincipal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

class UserProvisioningServiceTest {

    private SupabaseAdminAuthClient adminAuthClient;
    private ProfileRepository profileRepository;
    private UserRoleRepository userRoleRepository;
    private FranchiseMemberRepository franchiseMemberRepository;
    private CafeRepository cafeRepository;
    private CafeMemberRepository cafeMemberRepository;
    private TenantAuthorizationService tenantAuth;
    private ActivityLogService activityLogService;
    private UserProvisioningService service;

    @BeforeEach
    void setUp() {
        adminAuthClient = mock(SupabaseAdminAuthClient.class);
        profileRepository = mock(ProfileRepository.class);
        userRoleRepository = mock(UserRoleRepository.class);
        franchiseMemberRepository = mock(FranchiseMemberRepository.class);
        cafeRepository = mock(CafeRepository.class);
        cafeMemberRepository = mock(CafeMemberRepository.class);
        tenantAuth = mock(TenantAuthorizationService.class);
        activityLogService = mock(ActivityLogService.class);

        service = new UserProvisioningService(
                adminAuthClient,
                profileRepository,
                userRoleRepository,
                franchiseMemberRepository,
                cafeRepository,
                cafeMemberRepository,
                tenantAuth,
                activityLogService
        );
    }

    @Test
    void blocksCrossTenantExistingUserHijacking() {
        UUID callerId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID franchiseB = UUID.randomUUID();
        UUID cafeA = UUID.randomUUID();
        UUID existingUserId = UUID.randomUUID();

        TenantPrincipal caller = new TenantPrincipal(callerId, "admin@a.test", false, Set.of(franchiseA), Set.of(cafeA));
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(caller));
        when(tenantAuth.hasCafePermission(cafeA, "staff")).thenReturn(true);

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeA);
        cafe.setFranchiseId(franchiseA);
        when(cafeRepository.findById(cafeA)).thenReturn(Optional.of(cafe));
        when(adminAuthClient.findUserIdByEmail("shared@other.test")).thenReturn(Optional.of(existingUserId));
        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(existingUserId, AppRole.master_admin)).thenReturn(false);

        ProfileEntity profile = new ProfileEntity();
        profile.setId(existingUserId);
        profile.setActive(true);
        when(profileRepository.findById(existingUserId)).thenReturn(Optional.of(profile));

        FranchiseMemberEntity otherMembership = new FranchiseMemberEntity();
        otherMembership.setFranchiseId(franchiseB);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(existingUserId)).thenReturn(List.of(otherMembership));

        ProvisionUserRequest req = new ProvisionUserRequest(
                "create_staff", "shared@other.test", "StrongPass1!", "Shared", null,
                franchiseA, cafeA, null, null, null, Map.of("orders", true), null
        );

        assertThatThrownBy(() -> service.provision(req))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.CONFLICT));

        verify(cafeMemberRepository, never()).save(any());
    }

    @Test
    void blocksSuspendedUserReactivationByNonMasterAdmin() {
        UUID callerId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID cafeA = UUID.randomUUID();
        UUID existingUserId = UUID.randomUUID();

        TenantPrincipal caller = new TenantPrincipal(callerId, "admin@a.test", false, Set.of(franchiseA), Set.of(cafeA));
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(caller));
        when(tenantAuth.hasCafePermission(cafeA, "staff")).thenReturn(true);

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeA);
        cafe.setFranchiseId(franchiseA);
        when(cafeRepository.findById(cafeA)).thenReturn(Optional.of(cafe));
        when(adminAuthClient.findUserIdByEmail("suspended@a.test")).thenReturn(Optional.of(existingUserId));

        ProfileEntity suspended = new ProfileEntity();
        suspended.setId(existingUserId);
        suspended.setActive(false);
        when(profileRepository.findById(existingUserId)).thenReturn(Optional.of(suspended));

        ProvisionUserRequest req = new ProvisionUserRequest(
                "create_staff", "suspended@a.test", "StrongPass1!", "Suspended", null,
                franchiseA, cafeA, null, null, null, null, null
        );

        assertThatThrownBy(() -> service.provision(req))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("suspended");

        verify(cafeMemberRepository, never()).save(any());
    }

    @Test
    void blocksGlobalSuspendOfMultiTenantUserByFranchiseAdmin() {
        UUID callerId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID franchiseB = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        TenantPrincipal caller = new TenantPrincipal(callerId, "fran@a.test", false, Set.of(franchiseA), Set.of());
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(caller));
        when(tenantAuth.isFranchiseAdmin(franchiseA)).thenReturn(true);
        when(cafeMemberRepository.existsByUserIdAndFranchiseId(targetUserId, franchiseA)).thenReturn(true);

        CafeMemberEntity mA = new CafeMemberEntity();
        mA.setFranchiseId(franchiseA);
        CafeMemberEntity mB = new CafeMemberEntity();
        mB.setFranchiseId(franchiseB);
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(targetUserId)).thenReturn(List.of(mA, mB));

        ProvisionUserRequest req = new ProvisionUserRequest(
                "set_user_active", null, null, null, null,
                franchiseA, null, targetUserId, false, "Leaving", null, null
        );

        assertThatThrownBy(() -> service.provision(req))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("multiple cafes/franchises");

        verify(profileRepository, never()).save(any());
    }

    @Test
    void createsStaffAndRecordsTrueActorRole() {
        UUID callerId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID cafeA = UUID.randomUUID();
        UUID createdUserId = UUID.randomUUID();

        TenantPrincipal caller = new TenantPrincipal(callerId, "cafe@a.test", false, Set.of(), Set.of(cafeA));
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(caller));
        when(tenantAuth.hasCafePermission(cafeA, "staff")).thenReturn(true);
        when(tenantAuth.isFranchiseAdmin(franchiseA)).thenReturn(false);

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeA);
        cafe.setFranchiseId(franchiseA);
        when(cafeRepository.findById(cafeA)).thenReturn(Optional.of(cafe));
        when(adminAuthClient.findUserIdByEmail("newstaff@a.test")).thenReturn(Optional.empty());
        when(adminAuthClient.createUser("newstaff@a.test", "StrongPass1!", "New Staff")).thenReturn(createdUserId);
        when(cafeMemberRepository.findByCafeIdAndUserId(cafeA, createdUserId)).thenReturn(Optional.empty());

        ProvisionUserRequest req = new ProvisionUserRequest(
                "create_staff", "newstaff@a.test", "StrongPass1!", "New Staff", "9876543210",
                null, cafeA, null, null, null, Map.of("orders", true, "menu", false), null
        );

        ProvisionUserResponse resp = service.provision(req);

        assertThat(resp.success()).isTrue();
        assertThat(resp.userId()).isEqualTo(createdUserId);
        verify(profileRepository).save(any(ProfileEntity.class));
        verify(cafeMemberRepository).save(any(CafeMemberEntity.class));
        verify(activityLogService).record(
                eq(callerId),
                eq("cafe@a.test"),
                eq(AppRole.cafe_admin),
                eq(franchiseA),
                eq(cafeA),
                eq("CREATE_STAFF"),
                eq("profiles"),
                eq(createdUserId.toString()),
                any()
        );
    }

    @Test
    void blocksRecoveryEmailForNonMasterAdmin() {
        TenantPrincipal caller = new TenantPrincipal(UUID.randomUUID(), "cafe@a.test", false, Set.of(), Set.of(UUID.randomUUID()));
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(caller));

        ProvisionUserRequest req = new ProvisionUserRequest(
                "trigger_password_reset_email", "user@a.test", null, null, null,
                null, null, null, null, null, null, "https://app.cafora.test/reset-password"
        );

        assertThatThrownBy(() -> service.provision(req))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("Master Admin");

        verify(adminAuthClient, never()).sendPasswordResetEmail(any(), any());
    }
}
