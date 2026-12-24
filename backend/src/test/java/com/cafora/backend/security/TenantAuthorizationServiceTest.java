package com.cafora.backend.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FeatureModuleEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.PlanFeatureEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.FeatureModuleRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlanFeatureRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

class TenantAuthorizationServiceTest {

    private FranchiseMemberRepository franchiseMemberRepo;
    private FranchiseRepository franchiseRepo;
    private CafeMemberRepository cafeMemberRepo;
    private CafeRepository cafeRepo;
    private FeatureModuleRepository featureModuleRepo;
    private PlanFeatureRepository planFeatureRepo;
    private TenantAuthorizationService service;

    private final UUID userId = UUID.randomUUID();
    private final UUID franchiseId = UUID.randomUUID();
    private final UUID otherFranchiseId = UUID.randomUUID();
    private final UUID cafeId = UUID.randomUUID();
    private final UUID modelId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        franchiseMemberRepo = mock(FranchiseMemberRepository.class);
        franchiseRepo = mock(FranchiseRepository.class);
        cafeMemberRepo = mock(CafeMemberRepository.class);
        cafeRepo = mock(CafeRepository.class);
        featureModuleRepo = mock(FeatureModuleRepository.class);
        planFeatureRepo = mock(PlanFeatureRepository.class);
        service = new TenantAuthorizationService(
                franchiseMemberRepo, franchiseRepo, cafeMemberRepo, cafeRepo, featureModuleRepo, planFeatureRepo
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticate(TenantPrincipal principal) {
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(principal.userId().toString(), null, List.of());
        auth.setDetails(principal);
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @Test
    void enforcesTenantIsolationBetweenFranchises() {
        FranchiseEntity active = mock(FranchiseEntity.class);
        when(active.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(franchiseRepo.findById(franchiseId)).thenReturn(Optional.of(active));
        when(franchiseMemberRepo.existsByFranchiseIdAndUserIdAndIsActiveTrue(franchiseId, userId)).thenReturn(true);

        authenticate(new TenantPrincipal(userId, "fran@cafora.test", false, Set.of(franchiseId), Set.of()));

        assertTrue(service.canAccessFranchise(franchiseId));
        assertFalse(service.canAccessFranchise(otherFranchiseId));
        assertFalse(service.isMasterAdmin());
    }

    @Test
    void enforcesStaffPermissionsAndRejectsSuspendedCafe() {
        CafeEntity cafe = mock(CafeEntity.class);
        when(cafe.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(cafe.getFranchiseId()).thenReturn(franchiseId);
        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));

        FranchiseEntity fran = mock(FranchiseEntity.class);
        when(fran.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(franchiseRepo.findById(franchiseId)).thenReturn(Optional.of(fran));

        CafeMemberEntity staff = mock(CafeMemberEntity.class);
        when(staff.getRole()).thenReturn(AppRole.staff);
        when(staff.getPermissions()).thenReturn(Map.of("orders", true, "settings", false));
        when(cafeMemberRepo.findByCafeIdAndUserIdAndIsActiveTrue(cafeId, userId)).thenReturn(Optional.of(staff));

        authenticate(new TenantPrincipal(userId, "staff@cafora.test", false, Set.of(), Set.of(cafeId)));

        assertTrue(service.hasCafePermission(cafeId, "orders"));
        assertFalse(service.hasCafePermission(cafeId, "settings"));

        when(cafe.getStatus()).thenReturn(EntityStatus.SUSPENDED);
        assertFalse(service.hasCafePermission(cafeId, "orders"));
    }

    @Test
    void preventsCafeFromEnablingModuleDisabledByFranchisePlan() {
        FeatureModuleEntity rewardsMod = mock(FeatureModuleEntity.class);
        when(rewardsMod.isGloballyEnabled()).thenReturn(true);
        when(featureModuleRepo.findById("rewards")).thenReturn(Optional.of(rewardsMod));

        FranchiseEntity fran = mock(FranchiseEntity.class);
        when(fran.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(fran.getModelId()).thenReturn(modelId);
        when(fran.getFeatureOverrides()).thenReturn(Map.of());
        when(franchiseRepo.findById(franchiseId)).thenReturn(Optional.of(fran));

        PlanFeatureEntity pf = mock(PlanFeatureEntity.class);
        when(pf.getModuleKey()).thenReturn("rewards");
        when(pf.isEnabled()).thenReturn(false);
        when(planFeatureRepo.findByModelId(modelId)).thenReturn(List.of(pf));

        CafeEntity cafe = mock(CafeEntity.class);
        when(cafe.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(cafe.getFranchiseId()).thenReturn(franchiseId);
        when(cafe.getFeatureConfig()).thenReturn(Map.of("rewards", true));
        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));

        assertFalse(service.hasCafeFeature(cafeId, "rewards"));
    }
}
