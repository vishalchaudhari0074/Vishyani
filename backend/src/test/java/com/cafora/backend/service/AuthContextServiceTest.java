package com.cafora.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FeatureModuleEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseModelEntity;
import com.cafora.backend.entity.PlanFeatureEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.repository.FeatureModuleRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.FranchiseModelRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlanFeatureRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.repository.UserRoleRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AuthContextServiceTest {

    private ProfileRepository profileRepo;
    private UserRoleRepository userRoleRepo;
    private FranchiseMemberRepository franchiseMemberRepo;
    private FranchiseRepository franchiseRepo;
    private FranchiseModelRepository modelRepo;
    private CafeMemberRepository cafeMemberRepo;
    private CafeRepository cafeRepo;
    private CafeSettingsRepository cafeSettingsRepo;
    private FeatureModuleRepository moduleRepo;
    private PlanFeatureRepository planFeatureRepo;
    private AuthContextService service;

    @BeforeEach
    void setUp() {
        profileRepo = mock(ProfileRepository.class);
        userRoleRepo = mock(UserRoleRepository.class);
        franchiseMemberRepo = mock(FranchiseMemberRepository.class);
        franchiseRepo = mock(FranchiseRepository.class);
        modelRepo = mock(FranchiseModelRepository.class);
        cafeMemberRepo = mock(CafeMemberRepository.class);
        cafeRepo = mock(CafeRepository.class);
        cafeSettingsRepo = mock(CafeSettingsRepository.class);
        moduleRepo = mock(FeatureModuleRepository.class);
        planFeatureRepo = mock(PlanFeatureRepository.class);
        service = new AuthContextService(
                profileRepo, userRoleRepo, franchiseMemberRepo, franchiseRepo, modelRepo,
                cafeMemberRepo, cafeRepo, cafeSettingsRepo, moduleRepo, planFeatureRepo
        );
    }

    @Test
    void returnsUnauthenticatedForMissingOrSuspendedProfile() {
        UUID missingId = UUID.randomUUID();
        when(profileRepo.findById(missingId)).thenReturn(Optional.empty());
        var missingRes = service.buildAuthContext(missingId);
        assertFalse(missingRes.authenticated());

        UUID suspendedId = UUID.randomUUID();
        ProfileEntity suspended = mock(ProfileEntity.class);
        when(suspended.isActive()).thenReturn(false);
        when(suspended.getSuspendedReason()).thenReturn("Suspended by admin");
        when(profileRepo.findById(suspendedId)).thenReturn(Optional.of(suspended));
        var suspRes = service.buildAuthContext(suspendedId);
        assertFalse(suspRes.authenticated());
        assertTrue(Boolean.TRUE.equals(suspRes.suspended()));
        assertEquals("Suspended by admin", suspRes.error());
    }

    @Test
    void buildsCafeStaffContextWithInheritedBrandingAndEffectiveFeatures() {
        UUID uid = UUID.randomUUID();
        UUID fid = UUID.randomUUID();
        UUID cid = UUID.randomUUID();
        UUID mid = UUID.randomUUID();

        ProfileEntity p = mock(ProfileEntity.class);
        when(p.getId()).thenReturn(uid);
        when(p.getEmail()).thenReturn("staff@cafora.test");
        when(p.getFullName()).thenReturn("Cafe Staff");
        when(p.isActive()).thenReturn(true);
        when(profileRepo.findById(uid)).thenReturn(Optional.of(p));
        when(userRoleRepo.existsByUserIdAndRoleAndIsActiveTrue(uid, AppRole.master_admin)).thenReturn(false);
        when(franchiseMemberRepo.findByUserIdAndIsActiveTrue(uid)).thenReturn(List.of());

        FeatureModuleEntity modOrders = mock(FeatureModuleEntity.class);
        when(modOrders.getModuleKey()).thenReturn("order_management");
        when(modOrders.isGloballyEnabled()).thenReturn(true);
        FeatureModuleEntity modRewards = mock(FeatureModuleEntity.class);
        when(modRewards.getModuleKey()).thenReturn("rewards");
        when(modRewards.isGloballyEnabled()).thenReturn(true);
        when(moduleRepo.findAllByOrderBySortOrderAsc()).thenReturn(List.of(modOrders, modRewards));

        CafeMemberEntity cm = mock(CafeMemberEntity.class);
        when(cm.getCafeId()).thenReturn(cid);
        when(cm.getRole()).thenReturn(AppRole.staff);
        when(cm.getPermissions()).thenReturn(Map.of("orders", true, "rewards", false));
        when(cafeMemberRepo.findByUserIdAndIsActiveTrue(uid)).thenReturn(List.of(cm));

        CafeEntity cafe = mock(CafeEntity.class);
        when(cafe.getId()).thenReturn(cid);
        when(cafe.getFranchiseId()).thenReturn(fid);
        when(cafe.getName()).thenReturn("Roast House");
        when(cafe.getCafeCode()).thenReturn("RH-01");
        when(cafe.getPublicCode()).thenReturn("roast-house");
        when(cafe.getTimezone()).thenReturn("Asia/Kolkata");
        when(cafe.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(cafe.getFeatureConfig()).thenReturn(Map.of("rewards", true)); // tries to enable disabled plan feature
        when(cafeRepo.findById(cid)).thenReturn(Optional.of(cafe));

        FranchiseEntity fran = mock(FranchiseEntity.class);
        when(fran.getId()).thenReturn(fid);
        when(fran.getName()).thenReturn("Roast Group");
        when(fran.getModelId()).thenReturn(mid);
        when(fran.getStatus()).thenReturn(EntityStatus.ACTIVE);
        when(fran.getFeatureOverrides()).thenReturn(Map.of());
        when(fran.getBrandingConfig()).thenReturn(Map.of("primary_color", "#222222", "tagline", "Brewed Fresh"));
        when(franchiseRepo.findById(fid)).thenReturn(Optional.of(fran));

        FranchiseModelEntity model = mock(FranchiseModelEntity.class);
        when(model.getId()).thenReturn(mid);
        when(model.isActive()).thenReturn(true);
        when(model.getMaxTablesPerCafe()).thenReturn(15);
        when(modelRepo.findById(mid)).thenReturn(Optional.of(model));

        PlanFeatureEntity pfOrders = mock(PlanFeatureEntity.class);
        when(pfOrders.getModuleKey()).thenReturn("order_management");
        when(pfOrders.isEnabled()).thenReturn(true);
        PlanFeatureEntity pfRewards = mock(PlanFeatureEntity.class);
        when(pfRewards.getModuleKey()).thenReturn("rewards");
        when(pfRewards.isEnabled()).thenReturn(false);
        when(planFeatureRepo.findByModelId(mid)).thenReturn(List.of(pfOrders, pfRewards));

        CafeSettingsEntity cs = mock(CafeSettingsEntity.class);
        when(cs.getPrimaryColor()).thenReturn("");
        when(cs.getTagline()).thenReturn("");
        when(cs.getQrCardConfig()).thenReturn(Map.of("paper_color", "#fffaf0"));
        when(cafeSettingsRepo.findByCafeId(cid)).thenReturn(Optional.of(cs));

        var res = service.buildAuthContext(uid);
        assertTrue(res.authenticated());
        assertEquals("staff", res.primaryRole());
        assertEquals(1, res.cafes().size());
        assertEquals("#222222", res.cafes().get(0).brandingConfig().get("primary_color"));
        assertEquals("#fffaf0", res.cafes().get(0).brandingConfig().get("paper_color"));
        assertEquals("Brewed Fresh", res.cafes().get(0).brandingConfig().get("tagline"));
        assertTrue(res.cafes().get(0).features().get("order_management"));
        assertFalse(res.cafes().get(0).features().get("rewards")); // clamped by franchise plan!
        verify(profileRepo).save(p);
    }
}
