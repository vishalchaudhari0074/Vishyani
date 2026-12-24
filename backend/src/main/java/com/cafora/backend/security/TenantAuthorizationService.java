package com.cafora.backend.security;

import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.FeatureModuleRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlanFeatureRepository;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

/**
 * Authoritative multi-tenant authorization & feature-module guard used by
 * Spring Security @PreAuthorize annotations and backend services.
 */
@Service("tenantAuth")
public class TenantAuthorizationService {

    private final FranchiseMemberRepository franchiseMemberRepository;
    private final FranchiseRepository franchiseRepository;
    private final CafeMemberRepository cafeMemberRepository;
    private final CafeRepository cafeRepository;
    private final FeatureModuleRepository featureModuleRepository;
    private final PlanFeatureRepository planFeatureRepository;

    public TenantAuthorizationService(
            FranchiseMemberRepository franchiseMemberRepository,
            FranchiseRepository franchiseRepository,
            CafeMemberRepository cafeMemberRepository,
            CafeRepository cafeRepository,
            FeatureModuleRepository featureModuleRepository,
            PlanFeatureRepository planFeatureRepository
    ) {
        this.franchiseMemberRepository = franchiseMemberRepository;
        this.franchiseRepository = franchiseRepository;
        this.cafeMemberRepository = cafeMemberRepository;
        this.cafeRepository = cafeRepository;
        this.featureModuleRepository = featureModuleRepository;
        this.planFeatureRepository = planFeatureRepository;
    }

    public Optional<TenantPrincipal> currentPrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getDetails() instanceof TenantPrincipal tp) {
            return Optional.of(tp);
        }
        return Optional.empty();
    }

    public boolean isMasterAdmin() {
        return currentPrincipal().map(TenantPrincipal::masterAdmin).orElse(false);
    }

    public boolean isFranchiseAdmin(UUID franchiseId) {
        return currentPrincipal().map(tp -> {
            if (!tp.franchiseIds().contains(franchiseId)) return false;
            return franchiseRepository.findById(franchiseId)
                    .map(f -> f.getStatus() == EntityStatus.ACTIVE)
                    .orElse(false)
                    && franchiseMemberRepository.existsByFranchiseIdAndUserIdAndIsActiveTrue(franchiseId, tp.userId());
        }).orElse(false);
    }

    public boolean canAccessFranchise(UUID franchiseId) {
        return isMasterAdmin() || isFranchiseAdmin(franchiseId);
    }

    public boolean isCafeAdmin(UUID cafeId) {
        return currentPrincipal().map(tp -> {
            Optional<CafeEntity> cafeOpt = cafeRepository.findById(cafeId);
            if (cafeOpt.isEmpty() || cafeOpt.get().getStatus() != EntityStatus.ACTIVE) {
                return false;
            }
            CafeEntity cafe = cafeOpt.get();
            Optional<FranchiseEntity> franOpt = franchiseRepository.findById(cafe.getFranchiseId());
            if (franOpt.isEmpty() || franOpt.get().getStatus() != EntityStatus.ACTIVE) {
                return false;
            }
            if (tp.masterAdmin()) return true;
            if (isFranchiseAdmin(cafe.getFranchiseId())) return true;
            return cafeMemberRepository.findByCafeIdAndUserIdAndIsActiveTrue(cafeId, tp.userId())
                    .map(m -> m.getRole() == AppRole.cafe_admin)
                    .orElse(false);
        }).orElse(false);
    }

    public boolean hasCafePermission(UUID cafeId, String permissionKey) {
        return currentPrincipal().map(tp -> {
            Optional<CafeEntity> cafeOpt = cafeRepository.findById(cafeId);
            if (cafeOpt.isEmpty() || cafeOpt.get().getStatus() != EntityStatus.ACTIVE) {
                return false;
            }
            CafeEntity cafe = cafeOpt.get();
            Optional<FranchiseEntity> franOpt = franchiseRepository.findById(cafe.getFranchiseId());
            if (franOpt.isEmpty() || franOpt.get().getStatus() != EntityStatus.ACTIVE) {
                return false;
            }

            if (tp.masterAdmin()) return true;
            if (isFranchiseAdmin(cafe.getFranchiseId())) return true;

            Optional<CafeMemberEntity> memberOpt = cafeMemberRepository
                    .findByCafeIdAndUserIdAndIsActiveTrue(cafeId, tp.userId());
            if (memberOpt.isEmpty()) return false;

            CafeMemberEntity member = memberOpt.get();
            if (member.getRole() == AppRole.cafe_admin) return true;
            Map<String, Object> perms = member.getPermissions();
            if (perms == null) return false;
            Object val = perms.get(permissionKey);
            return Boolean.TRUE.equals(val) || "true".equalsIgnoreCase(String.valueOf(val));
        }).orElse(false);
    }

    public boolean hasFranchiseFeature(UUID franchiseId, String moduleKey) {
        boolean globallyEnabled = featureModuleRepository.findById(moduleKey)
                .map(m -> m.isGloballyEnabled())
                .orElse(false);
        if (!globallyEnabled) return false;

        Optional<FranchiseEntity> franOpt = franchiseRepository.findById(franchiseId);
        if (franOpt.isEmpty() || franOpt.get().getStatus() != EntityStatus.ACTIVE) return false;

        FranchiseEntity fran = franOpt.get();
        Map<String, Object> overrides = fran.getFeatureOverrides();
        if (overrides != null && overrides.containsKey(moduleKey) && overrides.get(moduleKey) != null) {
            return Boolean.parseBoolean(String.valueOf(overrides.get(moduleKey)));
        }

        return planFeatureRepository.findByModelId(fran.getModelId()).stream()
                .filter(pf -> moduleKey.equals(pf.getModuleKey()))
                .findFirst()
                .map(pf -> pf.isEnabled())
                .orElse(false);
    }

    public boolean hasCafeFeature(UUID cafeId, String moduleKey) {
        Optional<CafeEntity> cafeOpt = cafeRepository.findById(cafeId);
        if (cafeOpt.isEmpty() || cafeOpt.get().getStatus() != EntityStatus.ACTIVE) return false;
        CafeEntity cafe = cafeOpt.get();
        if (!hasFranchiseFeature(cafe.getFranchiseId(), moduleKey)) return false;

        Map<String, Object> cfg = cafe.getFeatureConfig();
        if (cfg != null && cfg.containsKey(moduleKey) && cfg.get(moduleKey) != null) {
            return Boolean.parseBoolean(String.valueOf(cfg.get(moduleKey)));
        }
        return true;
    }
}
