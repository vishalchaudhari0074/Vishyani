package com.cafora.backend.service;

import com.cafora.backend.constants.AppRoles;
import com.cafora.backend.dto.AuthContextResponse;
import com.cafora.backend.dto.AuthContextResponse.CafeMembershipDto;
import com.cafora.backend.dto.AuthContextResponse.FranchiseMembershipDto;
import com.cafora.backend.dto.AuthContextResponse.UserProfileDto;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FeatureModuleEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseMemberEntity;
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
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves the authenticated caller's complete role, tenant memberships,
 * effective feature flags, and inherited branding config from PostgreSQL.
 */
@Service
public class AuthContextService {

    private final ProfileRepository profileRepository;
    private final UserRoleRepository userRoleRepository;
    private final FranchiseMemberRepository franchiseMemberRepository;
    private final FranchiseRepository franchiseRepository;
    private final FranchiseModelRepository franchiseModelRepository;
    private final CafeMemberRepository cafeMemberRepository;
    private final CafeRepository cafeRepository;
    private final CafeSettingsRepository cafeSettingsRepository;
    private final FeatureModuleRepository featureModuleRepository;
    private final PlanFeatureRepository planFeatureRepository;

    public AuthContextService(
            ProfileRepository profileRepository,
            UserRoleRepository userRoleRepository,
            FranchiseMemberRepository franchiseMemberRepository,
            FranchiseRepository franchiseRepository,
            FranchiseModelRepository franchiseModelRepository,
            CafeMemberRepository cafeMemberRepository,
            CafeRepository cafeRepository,
            CafeSettingsRepository cafeSettingsRepository,
            FeatureModuleRepository featureModuleRepository,
            PlanFeatureRepository planFeatureRepository
    ) {
        this.profileRepository = profileRepository;
        this.userRoleRepository = userRoleRepository;
        this.franchiseMemberRepository = franchiseMemberRepository;
        this.franchiseRepository = franchiseRepository;
        this.franchiseModelRepository = franchiseModelRepository;
        this.cafeMemberRepository = cafeMemberRepository;
        this.cafeRepository = cafeRepository;
        this.cafeSettingsRepository = cafeSettingsRepository;
        this.featureModuleRepository = featureModuleRepository;
        this.planFeatureRepository = planFeatureRepository;
    }

    @Transactional
    public AuthContextResponse buildAuthContext(UUID userId) {
        ProfileEntity profile = profileRepository.findById(userId).orElse(null);
        if (profile == null) {
            return new AuthContextResponse(false, null, "Profile not provisioned", null, null, null, null, null);
        }
        if (!profile.isActive()) {
            String msg = profile.getSuspendedReason() != null && !profile.getSuspendedReason().isBlank()
                    ? profile.getSuspendedReason()
                    : "Your account has been suspended.";
            return new AuthContextResponse(false, true, msg, null, null, null, null, null);
        }

        profile.setLastLoginAt(Instant.now());
        profileRepository.save(profile);

        boolean isMaster = userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin);
        List<FeatureModuleEntity> modules = featureModuleRepository.findAllByOrderBySortOrderAsc();

        List<FranchiseMembershipDto> franchises = new ArrayList<>();
        for (FranchiseMemberEntity fm : franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)) {
            FranchiseEntity f = franchiseRepository.findById(fm.getFranchiseId()).orElse(null);
            if (f == null || f.getStatus() == EntityStatus.ARCHIVED) continue;
            FranchiseModelEntity m = franchiseModelRepository.findById(f.getModelId()).orElse(null);
            if (m == null) continue;

            Map<String, Boolean> franFeatures = computeFranchiseFeatures(modules, f, m);
            franchises.add(new FranchiseMembershipDto(
                    f.getId(),
                    f.getName(),
                    f.getFranchiseCode(),
                    f.getLogoUrl(),
                    f.getStatus().name(),
                    f.getBrandingConfig() != null ? f.getBrandingConfig() : Map.of(),
                    m.getId(),
                    m.getName(),
                    m.getCode(),
                    m.getMaxCafes(),
                    m.getMaxTablesPerCafe(),
                    fm.getRole().name(),
                    franFeatures
            ));
        }

        List<CafeMembershipDto> cafes = new ArrayList<>();
        for (CafeMemberEntity cm : cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)) {
            CafeEntity c = cafeRepository.findById(cm.getCafeId()).orElse(null);
            if (c == null || c.getStatus() == EntityStatus.ARCHIVED) continue;
            FranchiseEntity f = franchiseRepository.findById(c.getFranchiseId()).orElse(null);
            if (f == null) continue;
            FranchiseModelEntity m = franchiseModelRepository.findById(f.getModelId()).orElse(null);
            if (m == null) continue;
            CafeSettingsEntity cs = cafeSettingsRepository.findByCafeId(c.getId()).orElse(null);

            Map<String, Boolean> franFeatures = computeFranchiseFeatures(modules, f, m);
            Map<String, Boolean> cafeFeatures = computeCafeFeatures(franFeatures, c);
            Map<String, Object> branding = buildEffectiveCafeBranding(cs, f.getBrandingConfig());
            Map<String, Boolean> perms = toBooleanMap(cm.getPermissions());

            cafes.add(new CafeMembershipDto(
                    c.getId(),
                    c.getFranchiseId(),
                    f.getName(),
                    f.getStatus().name(),
                    c.getName(),
                    c.getCafeCode(),
                    c.getPublicCode(),
                    c.getLogoUrl(),
                    c.getWhatsappNumber(),
                    c.getOpeningHours(),
                    c.getTimezone(),
                    c.getStatus().name(),
                    branding,
                    cm.getRole().name(),
                    perms,
                    m.getMaxTablesPerCafe(),
                    cafeFeatures
            ));
        }

        String primaryRole;
        if (isMaster) {
            primaryRole = AppRoles.MASTER_ADMIN;
        } else if (!franchises.isEmpty()) {
            primaryRole = AppRoles.FRANCHISE_ADMIN;
        } else if (!cafes.isEmpty()) {
            primaryRole = cafes.get(0).role();
        } else {
            primaryRole = null;
        }

        return new AuthContextResponse(
                true,
                null,
                null,
                new UserProfileDto(profile.getId(), profile.getEmail(), profile.getFullName(), profile.getPhone()),
                primaryRole,
                isMaster,
                franchises,
                cafes
        );
    }

    private Map<String, Boolean> computeFranchiseFeatures(
            List<FeatureModuleEntity> modules,
            FranchiseEntity franchise,
            FranchiseModelEntity model
    ) {
        Map<String, Boolean> planFlags = new LinkedHashMap<>();
        for (PlanFeatureEntity pf : planFeatureRepository.findByModelId(model.getId())) {
            planFlags.put(pf.getModuleKey(), pf.isEnabled());
        }

        Map<String, Object> overrides = franchise.getFeatureOverrides() != null
                ? franchise.getFeatureOverrides()
                : Map.of();

        Map<String, Boolean> result = new LinkedHashMap<>();
        for (FeatureModuleEntity mod : modules) {
            boolean enabled = false;
            if (mod.isGloballyEnabled() && franchise.getStatus() == EntityStatus.ACTIVE && model.isActive()) {
                Object overrideVal = overrides.get(mod.getModuleKey());
                if (overrideVal != null) {
                    enabled = Boolean.parseBoolean(String.valueOf(overrideVal));
                } else {
                    enabled = planFlags.getOrDefault(mod.getModuleKey(), false);
                }
            }
            result.put(mod.getModuleKey(), enabled);
        }
        return result;
    }

    private Map<String, Boolean> computeCafeFeatures(Map<String, Boolean> franFeatures, CafeEntity cafe) {
        Map<String, Object> cfg = cafe.getFeatureConfig() != null ? cafe.getFeatureConfig() : Map.of();
        Map<String, Boolean> result = new LinkedHashMap<>();
        for (Map.Entry<String, Boolean> entry : franFeatures.entrySet()) {
            String key = entry.getKey();
            boolean allowed = cafe.getStatus() == EntityStatus.ACTIVE && entry.getValue();
            if (allowed && cfg.containsKey(key) && cfg.get(key) != null) {
                allowed = Boolean.parseBoolean(String.valueOf(cfg.get(key)));
            }
            result.put(key, allowed);
        }
        return result;
    }

    private Map<String, Object> buildEffectiveCafeBranding(
            CafeSettingsEntity cs,
            Map<String, Object> franBrandingRaw
    ) {
        Map<String, Object> fb = franBrandingRaw != null ? franBrandingRaw : Map.of();
        Map<String, Object> qrCfg = cs != null && cs.getQrCardConfig() != null ? cs.getQrCardConfig() : Map.of();

        Map<String, Object> branding = new LinkedHashMap<>();
        branding.put("primary_color", pick(cs != null ? cs.getPrimaryColor() : null, str(fb, "primary_color"), "#132043"));
        branding.put("secondary_color", pick(cs != null ? cs.getSecondaryColor() : null, str(fb, "secondary_color"), "#1b2b57"));
        branding.put("background_color", pick(cs != null ? cs.getBackgroundColor() : null, str(fb, "background_color"), "#0b132b"));
        branding.put("accent_color", pick(cs != null ? cs.getAccentColor() : null, str(fb, "accent_color"), "#2f5fde"));
        branding.put("highlight_color", pick(cs != null ? cs.getHighlightColor() : null, str(fb, "highlight_color"), "#f4b400"));
        branding.put("paper_color", pick(str(qrCfg, "paper_color"), str(fb, "paper_color"), "#f5f6fa"));
        branding.put("tagline", pick(cs != null ? cs.getTagline() : null, str(fb, "tagline"), "Scan · Order · Enjoy"));
        branding.put("franchise_branding", fb);
        return branding;
    }

    private Map<String, Boolean> toBooleanMap(Map<String, Object> raw) {
        Map<String, Boolean> out = new LinkedHashMap<>();
        if (raw == null) return out;
        for (Map.Entry<String, Object> e : raw.entrySet()) {
            out.put(e.getKey(), Boolean.TRUE.equals(e.getValue()) || "true".equalsIgnoreCase(String.valueOf(e.getValue())));
        }
        return out;
    }

    private String str(Map<String, Object> map, String key) {
        Object val = map.get(key);
        return val == null ? null : String.valueOf(val);
    }

    private String pick(String first, String second, String fallback) {
        if (first != null && !first.isBlank()) return first;
        if (second != null && !second.isBlank()) return second;
        return fallback;
    }
}
