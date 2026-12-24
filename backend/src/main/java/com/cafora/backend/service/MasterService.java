package com.cafora.backend.service;

import com.cafora.backend.dto.ActivityLogDto;
import com.cafora.backend.dto.FeatureModuleDto;
import com.cafora.backend.dto.FranchiseDto;
import com.cafora.backend.dto.FranchiseModelDto;
import com.cafora.backend.dto.FranchiseModelUpsertRequest;
import com.cafora.backend.dto.FranchiseUpsertRequest;
import com.cafora.backend.dto.MasterAnalyticsDto;
import com.cafora.backend.dto.PlatformWelcomeSettingsDto;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FeatureModuleEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseMemberEntity;
import com.cafora.backend.entity.FranchiseModelEntity;
import com.cafora.backend.entity.PlanFeatureEntity;
import com.cafora.backend.entity.PlatformWelcomeSettingsEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.FeatureModuleRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.FranchiseModelRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlanFeatureRepository;
import com.cafora.backend.repository.PlatformWelcomeSettingsRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.security.TenantPrincipal;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MasterService {

    private final FranchiseRepository franchiseRepository;
    private final FranchiseModelRepository modelRepository;
    private final FeatureModuleRepository moduleRepository;
    private final PlanFeatureRepository planFeatureRepository;
    private final FranchiseMemberRepository franchiseMemberRepository;
    private final CafeRepository cafeRepository;
    private final ProfileRepository profileRepository;
    private final PlatformWelcomeSettingsRepository welcomeRepository;
    private final ActivityLogService activityLogService;
    private final TenantAuthorizationService tenantAuth;
    private final JdbcTemplate jdbcTemplate;

    public MasterService(
            FranchiseRepository franchiseRepository,
            FranchiseModelRepository modelRepository,
            FeatureModuleRepository moduleRepository,
            PlanFeatureRepository planFeatureRepository,
            FranchiseMemberRepository franchiseMemberRepository,
            CafeRepository cafeRepository,
            ProfileRepository profileRepository,
            PlatformWelcomeSettingsRepository welcomeRepository,
            ActivityLogService activityLogService,
            TenantAuthorizationService tenantAuth,
            JdbcTemplate jdbcTemplate
    ) {
        this.franchiseRepository = franchiseRepository;
        this.modelRepository = modelRepository;
        this.moduleRepository = moduleRepository;
        this.planFeatureRepository = planFeatureRepository;
        this.franchiseMemberRepository = franchiseMemberRepository;
        this.cafeRepository = cafeRepository;
        this.profileRepository = profileRepository;
        this.welcomeRepository = welcomeRepository;
        this.activityLogService = activityLogService;
        this.tenantAuth = tenantAuth;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public MasterAnalyticsDto getAnalytics() {
        long totalFranchises = franchiseRepository.countByStatusNot(EntityStatus.ARCHIVED);
        long activeFranchises = franchiseRepository.countByStatus(EntityStatus.ACTIVE);
        long suspendedFranchises = franchiseRepository.countByStatus(EntityStatus.SUSPENDED);

        Long totalCafes = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM public.cafes WHERE status <> 'ARCHIVED'", Long.class);
        Long activeCafes = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM public.cafes WHERE status = 'ACTIVE'", Long.class);
        Long totalAdmins = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM (
                  SELECT user_id FROM public.franchise_members WHERE is_active = TRUE
                  UNION
                  SELECT user_id FROM public.cafe_members WHERE is_active = TRUE AND role = 'cafe_admin'
                ) uniq_admins
                """,
                Long.class
        );
        Long totalOrders = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM public.orders", Long.class);
        BigDecimal overallSales = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(total_amount), 0) FROM public.orders WHERE status <> 'Cancelled'",
                BigDecimal.class
        );

        List<MasterAnalyticsDto.FranchiseRow> rows = jdbcTemplate.query(
                """
                SELECT f.id, f.name, f.franchise_code, f.status::text, m.name AS model_name,
                  (SELECT COUNT(*) FROM public.cafes c WHERE c.franchise_id = f.id AND c.status <> 'ARCHIVED') AS cafe_count,
                  (SELECT COUNT(*) FROM public.orders o WHERE o.franchise_id = f.id) AS order_count,
                  (SELECT COALESCE(SUM(o.total_amount), 0) FROM public.orders o WHERE o.franchise_id = f.id AND o.status <> 'Cancelled') AS total_sales
                FROM public.franchises f
                JOIN public.franchise_models m ON m.id = f.model_id
                WHERE f.status <> 'ARCHIVED'
                ORDER BY f.created_at DESC
                """,
                (rs, rowNum) -> new MasterAnalyticsDto.FranchiseRow(
                        UUID.fromString(rs.getString("id")),
                        rs.getString("name"),
                        rs.getString("franchise_code"),
                        rs.getString("status"),
                        rs.getString("model_name"),
                        rs.getLong("cafe_count"),
                        rs.getLong("order_count"),
                        rs.getBigDecimal("total_sales")
                )
        );

        return new MasterAnalyticsDto(
                new MasterAnalyticsDto.Summary(
                        totalFranchises,
                        activeFranchises,
                        suspendedFranchises,
                        totalCafes != null ? totalCafes : 0L,
                        activeCafes != null ? activeCafes : 0L,
                        totalAdmins != null ? totalAdmins : 0L,
                        totalOrders != null ? totalOrders : 0L,
                        overallSales != null ? overallSales : BigDecimal.ZERO
                ),
                rows
        );
    }

    @Transactional(readOnly = true)
    public List<FranchiseDto> listFranchises() {
        return franchiseRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toFranchiseDto)
                .toList();
    }

    @Transactional
    public FranchiseDto saveFranchise(UUID existingId, FranchiseUpsertRequest req) {
        modelRepository.findById(req.modelId())
                .orElseThrow(() -> new ResourceNotFoundException("Franchise model not found."));

        FranchiseEntity entity;
        boolean isNew = existingId == null;
        if (isNew) {
            entity = new FranchiseEntity();
            entity.setBrandingConfig(new LinkedHashMap<>());
            entity.setFeatureOverrides(new LinkedHashMap<>());
            tenantAuth.currentPrincipal().ifPresent(p -> entity.setCreatedBy(p.userId()));
        } else {
            entity = franchiseRepository.findById(existingId)
                    .orElseThrow(() -> new ResourceNotFoundException("Franchise not found."));
        }

        entity.setName(req.name().trim());
        entity.setFranchiseCode(req.franchiseCode().trim().toUpperCase());
        entity.setLogoUrl(trimOrNull(req.logoUrl()));
        entity.setContactName(trimOrNull(req.contactName()));
        entity.setContactEmail(trimOrNull(req.contactEmail()));
        entity.setContactPhone(trimOrNull(req.contactPhone()));
        entity.setAddress(trimOrNull(req.address()));
        entity.setModelId(req.modelId());
        entity.setStatus(req.status() != null ? req.status() : (isNew ? EntityStatus.ACTIVE : entity.getStatus()));

        if (req.featureOverrides() != null) {
            Map<String, Object> mergedOverrides = new LinkedHashMap<>(
                    entity.getFeatureOverrides() != null ? entity.getFeatureOverrides() : Map.of()
            );
            mergedOverrides.putAll(req.featureOverrides());
            entity.setFeatureOverrides(mergedOverrides);
        }

        // Safe JSONB merge so welcome & secondary theme keys are never wiped!
        if (req.brandingConfig() != null) {
            Map<String, Object> mergedBranding = new LinkedHashMap<>(
                    entity.getBrandingConfig() != null ? entity.getBrandingConfig() : Map.of()
            );
            mergedBranding.putAll(req.brandingConfig());
            entity.setBrandingConfig(mergedBranding);
        }

        FranchiseEntity saved = franchiseRepository.save(entity);
        recordMasterLog(isNew ? "FRANCHISE_CREATED" : "FRANCHISE_UPDATED", "franchises", saved.getId().toString(), saved.getId(), Map.of("name", saved.getName()));
        return toFranchiseDto(saved);
    }

    @Transactional
    public FranchiseDto updateFranchiseStatus(UUID franchiseId, EntityStatus status) {
        FranchiseEntity f = franchiseRepository.findById(franchiseId)
                .orElseThrow(() -> new ResourceNotFoundException("Franchise not found."));
        f.setStatus(status);
        f.setArchivedAt(status == EntityStatus.ARCHIVED ? Instant.now() : null);
        FranchiseEntity saved = franchiseRepository.save(f);
        recordMasterLog("FRANCHISE_STATUS_UPDATED", "franchises", saved.getId().toString(), saved.getId(), Map.of("status", status.name()));
        return toFranchiseDto(saved);
    }

    @Transactional(readOnly = true)
    public List<FeatureModuleDto> listFeatureModules() {
        return moduleRepository.findAllByOrderBySortOrderAsc().stream()
                .map(m -> new FeatureModuleDto(m.getModuleKey(), m.getName(), m.getDescription(), m.getCategory(), m.isGloballyEnabled(), m.getSortOrder()))
                .toList();
    }

    @Transactional
    public FeatureModuleDto toggleGlobalFeatureModule(String moduleKey, boolean enabled) {
        FeatureModuleEntity m = moduleRepository.findById(moduleKey)
                .orElseThrow(() -> new ResourceNotFoundException("Feature module not found."));
        m.setGloballyEnabled(enabled);
        FeatureModuleEntity saved = moduleRepository.save(m);
        recordMasterLog("FEATURE_MODULE_TOGGLED", "feature_modules", moduleKey, null, Map.of("isGloballyEnabled", enabled));
        return new FeatureModuleDto(saved.getModuleKey(), saved.getName(), saved.getDescription(), saved.getCategory(), saved.isGloballyEnabled(), saved.getSortOrder());
    }

    @Transactional(readOnly = true)
    public List<FranchiseModelDto> listModels() {
        return modelRepository.findAllByOrderBySortOrderAsc().stream()
                .map(this::toModelDto)
                .toList();
    }

    @Transactional
    public FranchiseModelDto saveModel(UUID existingId, FranchiseModelUpsertRequest req) {
        FranchiseModelEntity model = existingId == null
                ? new FranchiseModelEntity()
                : modelRepository.findById(existingId)
                        .orElseThrow(() -> new ResourceNotFoundException("Franchise model not found."));

        if (!model.isSystem()) {
            model.setCode(req.code().trim().toLowerCase());
        }
        model.setName(req.name().trim());
        model.setDescription(trimOrNull(req.description()));
        model.setMaxCafes(Math.max(1, req.maxCafes()));
        model.setMaxTablesPerCafe(Math.max(1, req.maxTablesPerCafe()));
        FranchiseModelEntity saved = modelRepository.save(model);

        if (req.enabledModules() != null) {
            for (Map.Entry<String, Boolean> entry : req.enabledModules().entrySet()) {
                PlanFeatureEntity pf = planFeatureRepository
                        .findByModelIdAndModuleKey(saved.getId(), entry.getKey())
                        .orElseGet(() -> {
                            PlanFeatureEntity n = new PlanFeatureEntity();
                            n.setModelId(saved.getId());
                            n.setModuleKey(entry.getKey());
                            n.setConfigLimits(Map.of());
                            return n;
                        });
                pf.setEnabled(Boolean.TRUE.equals(entry.getValue()));
                planFeatureRepository.save(pf);
            }
        }
        recordMasterLog(existingId == null ? "MODEL_CREATED" : "MODEL_UPDATED", "franchise_models", saved.getId().toString(), null, Map.of("code", saved.getCode()));
        return toModelDto(saved);
    }

    @Transactional
    public void deleteModel(UUID modelId) {
        FranchiseModelEntity model = modelRepository.findById(modelId)
                .orElseThrow(() -> new ResourceNotFoundException("Franchise model not found."));
        if (model.isSystem()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SYSTEM_MODEL_PROTECTED", "System franchise models cannot be deleted.");
        }
        long assigned = franchiseRepository.countByModelId(modelId);
        if (assigned > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "MODEL_IN_USE", "Cannot delete model: " + assigned + " franchise(s) are assigned to it.");
        }
        modelRepository.delete(model);
        recordMasterLog("MODEL_DELETED", "franchise_models", modelId.toString(), null, Map.of("code", model.getCode()));
    }

    @Transactional(readOnly = true)
    public PlatformWelcomeSettingsDto getWelcomeSettings() {
        PlatformWelcomeSettingsEntity e = welcomeRepository.findById(Boolean.TRUE).orElseGet(PlatformWelcomeSettingsEntity::new);
        return new PlatformWelcomeSettingsDto(
                e.isWelcomeEnabled(),
                e.isAllowCafeCustomization(),
                e.getAllowedAnimationStyles(),
                e.getMaxDurationSeconds(),
                e.getDefaultHeading(),
                e.getDefaultSubtitle(),
                e.getDefaultMessage(),
                e.getDefaultAnimationStyle(),
                e.getDefaultDurationSeconds(),
                e.getDefaultPrimaryColor(),
                e.getDefaultSecondaryColor(),
                e.getDefaultBackgroundColor(),
                e.getDefaultAccentColor()
        );
    }

    @Transactional
    public PlatformWelcomeSettingsDto saveWelcomeSettings(PlatformWelcomeSettingsDto dto) {
        PlatformWelcomeSettingsEntity e = welcomeRepository.findById(Boolean.TRUE).orElseGet(PlatformWelcomeSettingsEntity::new);
        e.setId(Boolean.TRUE);
        e.setWelcomeEnabled(dto.welcomeEnabled());
        e.setAllowCafeCustomization(dto.allowCafeCustomization());
        e.setAllowedAnimationStyles(dto.allowedAnimationStyles().isEmpty() ? List.of("minimal") : dto.allowedAnimationStyles());
        e.setMaxDurationSeconds(clamp(dto.maxDurationSeconds(), new BigDecimal("1.5"), new BigDecimal("8.0")));
        e.setDefaultHeading(dto.defaultHeading().trim());
        e.setDefaultSubtitle(dto.defaultSubtitle() != null ? dto.defaultSubtitle().trim() : "");
        e.setDefaultMessage(dto.defaultMessage() != null ? dto.defaultMessage().trim() : "");
        e.setDefaultAnimationStyle(dto.defaultAnimationStyle());
        e.setDefaultDurationSeconds(clamp(dto.defaultDurationSeconds(), new BigDecimal("1.0"), e.getMaxDurationSeconds()));
        if (dto.defaultPrimaryColor() != null) e.setDefaultPrimaryColor(dto.defaultPrimaryColor());
        if (dto.defaultSecondaryColor() != null) e.setDefaultSecondaryColor(dto.defaultSecondaryColor());
        if (dto.defaultBackgroundColor() != null) e.setDefaultBackgroundColor(dto.defaultBackgroundColor());
        if (dto.defaultAccentColor() != null) e.setDefaultAccentColor(dto.defaultAccentColor());
        tenantAuth.currentPrincipal().ifPresent(p -> e.setUpdatedBy(p.userId()));
        welcomeRepository.save(e);
        recordMasterLog("WELCOME_POLICY_UPDATED", "platform_welcome_settings", "true", null, Map.of());
        return getWelcomeSettings();
    }

    @Transactional(readOnly = true)
    public List<ActivityLogDto> listActivityLogs(int limit) {
        return activityLogService.listPlatformLogs(limit);
    }

    private FranchiseDto toFranchiseDto(FranchiseEntity f) {
        FranchiseModelEntity m = modelRepository.findById(f.getModelId()).orElse(null);
        long cafeCount = cafeRepository.countByFranchiseIdAndStatusNot(f.getId(), EntityStatus.ARCHIVED);
        List<FranchiseDto.AdminSummary> admins = new ArrayList<>();
        for (FranchiseMemberEntity fm : franchiseMemberRepository.findByFranchiseIdAndIsActiveTrue(f.getId())) {
            ProfileEntity p = profileRepository.findById(fm.getUserId()).orElse(null);
            if (p != null) {
                admins.add(new FranchiseDto.AdminSummary(p.getId(), p.getEmail(), p.getFullName(), p.isActive()));
            }
        }
        return new FranchiseDto(
                f.getId(),
                f.getName(),
                f.getFranchiseCode(),
                f.getLogoUrl(),
                f.getContactName(),
                f.getContactEmail(),
                f.getContactPhone(),
                f.getAddress(),
                f.getModelId(),
                f.getStatus().name(),
                f.getFeatureOverrides() != null ? f.getFeatureOverrides() : Map.of(),
                f.getBrandingConfig() != null ? f.getBrandingConfig() : Map.of(),
                f.getCreatedAt(),
                f.getUpdatedAt(),
                m != null ? new FranchiseDto.ModelSummary(m.getId(), m.getName(), m.getCode(), m.getMaxCafes(), m.getMaxTablesPerCafe()) : null,
                cafeCount,
                admins
        );
    }

    private FranchiseModelDto toModelDto(FranchiseModelEntity m) {
        List<FranchiseModelDto.PlanFeatureFlag> flags = planFeatureRepository.findByModelId(m.getId()).stream()
                .map(pf -> new FranchiseModelDto.PlanFeatureFlag(pf.getModuleKey(), pf.isEnabled()))
                .toList();
        return new FranchiseModelDto(m.getId(), m.getCode(), m.getName(), m.getDescription(), m.getMaxCafes(), m.getMaxTablesPerCafe(), m.isActive(), m.isSystem(), m.getSortOrder(), flags);
    }

    private void recordMasterLog(String action, String entityType, String entityId, UUID franchiseId, Map<String, Object> details) {
        TenantPrincipal p = tenantAuth.currentPrincipal().orElse(null);
        activityLogService.record(
                p != null ? p.userId() : null,
                p != null ? p.email() : null,
                AppRole.master_admin,
                franchiseId,
                null,
                action,
                entityType,
                entityId,
                details
        );
    }

    private String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private BigDecimal clamp(BigDecimal val, BigDecimal min, BigDecimal max) {
        if (val == null) return min;
        if (val.compareTo(min) < 0) return min;
        if (val.compareTo(max) > 0) return max;
        return val;
    }
}
