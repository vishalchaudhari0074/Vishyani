package com.cafora.backend.service;

import com.cafora.backend.dto.CafeDto;
import com.cafora.backend.dto.CafeUpsertRequest;
import com.cafora.backend.dto.FranchiseAnalyticsDto;
import com.cafora.backend.dto.FranchiseBrandingUpdateRequest;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.repository.FranchiseRepository;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FranchiseService {

    private final FranchiseRepository franchiseRepository;
    private final CafeRepository cafeRepository;
    private final CafeSettingsRepository cafeSettingsRepository;
    private final CafeMemberRepository cafeMemberRepository;
    private final ProfileRepository profileRepository;
    private final TenantAuthorizationService tenantAuth;
    private final ActivityLogService activityLogService;
    private final JdbcTemplate jdbcTemplate;

    public FranchiseService(
            FranchiseRepository franchiseRepository,
            CafeRepository cafeRepository,
            CafeSettingsRepository cafeSettingsRepository,
            CafeMemberRepository cafeMemberRepository,
            ProfileRepository profileRepository,
            TenantAuthorizationService tenantAuth,
            ActivityLogService activityLogService,
            JdbcTemplate jdbcTemplate
    ) {
        this.franchiseRepository = franchiseRepository;
        this.cafeRepository = cafeRepository;
        this.cafeSettingsRepository = cafeSettingsRepository;
        this.cafeMemberRepository = cafeMemberRepository;
        this.profileRepository = profileRepository;
        this.tenantAuth = tenantAuth;
        this.activityLogService = activityLogService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public FranchiseAnalyticsDto getAnalytics(UUID franchiseId, int days) {
        int safeDays = Math.max(1, Math.min(days, 365));
        long totalCafes = cafeRepository.countByFranchiseIdAndStatusNot(franchiseId, EntityStatus.ARCHIVED);
        long activeCafes = cafeRepository.countByFranchiseIdAndStatus(franchiseId, EntityStatus.ACTIVE);

        Long totalOrders = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM public.orders WHERE franchise_id = ?", Long.class, franchiseId);

        // Per-cafe timezone calculation (fixes hardcoded Asia/Kolkata)
        BigDecimal dailySales = jdbcTemplate.queryForObject(
                """
                SELECT COALESCE(SUM(o.total_amount), 0)
                FROM public.orders o
                JOIN public.cafes c ON c.id = o.cafe_id
                WHERE o.franchise_id = ?
                  AND o.status <> 'Cancelled'
                  AND o.created_at >= date_trunc('day', NOW() AT TIME ZONE COALESCE(NULLIF(c.timezone, ''), 'Asia/Kolkata'))
                                      AT TIME ZONE COALESCE(NULLIF(c.timezone, ''), 'Asia/Kolkata')
                """,
                BigDecimal.class,
                franchiseId
        );

        BigDecimal monthlySales = jdbcTemplate.queryForObject(
                """
                SELECT COALESCE(SUM(o.total_amount), 0)
                FROM public.orders o
                WHERE o.franchise_id = ?
                  AND o.status <> 'Cancelled'
                  AND o.created_at >= (NOW() - make_interval(days => ?))
                """,
                BigDecimal.class,
                franchiseId,
                safeDays
        );

        List<FranchiseAnalyticsDto.CafeRow> cafes = jdbcTemplate.query(
                """
                SELECT c.id, c.name, c.cafe_code, c.status::text,
                  (SELECT COUNT(*) FROM public.orders o WHERE o.cafe_id = c.id) AS total_orders,
                  (SELECT COUNT(*) FROM public.orders o WHERE o.cafe_id = c.id AND o.status IN ('New', 'Accepted', 'Preparing', 'Ready')) AS active_orders,
                  (SELECT COALESCE(SUM(o.total_amount), 0) FROM public.orders o WHERE o.cafe_id = c.id AND o.status <> 'Cancelled') AS total_sales
                FROM public.cafes c
                WHERE c.franchise_id = ? AND c.status <> 'ARCHIVED'
                ORDER BY c.created_at DESC
                """,
                (rs, rowNum) -> new FranchiseAnalyticsDto.CafeRow(
                        UUID.fromString(rs.getString("id")),
                        rs.getString("name"),
                        rs.getString("cafe_code"),
                        rs.getString("status"),
                        rs.getLong("total_orders"),
                        rs.getLong("active_orders"),
                        rs.getBigDecimal("total_sales")
                ),
                franchiseId
        );

        List<FranchiseAnalyticsDto.PopularItem> popularItems = jdbcTemplate.query(
                """
                SELECT oi.item_name, SUM(oi.quantity) AS total_qty, SUM(oi.subtotal) AS total_rev
                FROM public.order_items oi
                JOIN public.orders o ON o.id = oi.order_id
                WHERE o.franchise_id = ? AND o.status <> 'Cancelled'
                GROUP BY oi.item_name
                ORDER BY SUM(oi.quantity) DESC
                LIMIT 10
                """,
                (rs, rowNum) -> new FranchiseAnalyticsDto.PopularItem(
                        rs.getString("item_name"),
                        rs.getLong("total_qty"),
                        rs.getBigDecimal("total_rev")
                ),
                franchiseId
        );

        return new FranchiseAnalyticsDto(
                new FranchiseAnalyticsDto.Summary(
                        totalCafes,
                        activeCafes,
                        totalOrders != null ? totalOrders : 0L,
                        dailySales != null ? dailySales : BigDecimal.ZERO,
                        monthlySales != null ? monthlySales : BigDecimal.ZERO
                ),
                cafes,
                popularItems
        );
    }

    @Transactional(readOnly = true)
    public List<CafeDto> listCafes(UUID franchiseId) {
        return cafeRepository.findByFranchiseIdOrderByCreatedAtDesc(franchiseId).stream()
                .map(this::toCafeDto)
                .toList();
    }

    @Transactional
    public CafeDto saveCafe(UUID franchiseId, UUID cafeId, CafeUpsertRequest req) {
        franchiseRepository.findById(franchiseId)
                .orElseThrow(() -> new ResourceNotFoundException("Franchise not found."));

        CafeEntity cafe;
        boolean isNew = cafeId == null;
        if (isNew) {
            cafe = new CafeEntity();
            cafe.setFranchiseId(franchiseId);
            tenantAuth.currentPrincipal().ifPresent(p -> cafe.setCreatedBy(p.userId()));
        } else {
            cafe = cafeRepository.findById(cafeId)
                    .filter(c -> c.getFranchiseId().equals(franchiseId))
                    .orElseThrow(() -> new ResourceNotFoundException("Cafe not found in this franchise."));
        }

        cafe.setName(req.name().trim());
        cafe.setCafeCode(req.cafeCode().trim().toUpperCase());
        cafe.setPublicCode(req.publicCode().trim().toLowerCase().replaceAll("[^a-z0-9-]", "-"));
        cafe.setLogoUrl(trimOrNull(req.logoUrl()));
        cafe.setAddress(trimOrNull(req.address()));
        cafe.setContactNumber(trimOrNull(req.contactNumber()));
        cafe.setWhatsappNumber(trimOrNull(req.whatsappNumber()));
        cafe.setOpeningHours(req.openingHours() != null && !req.openingHours().isBlank() ? req.openingHours().trim() : "09:00 AM - 11:00 PM");
        if (req.timezone() != null && !req.timezone().isBlank()) {
            cafe.setTimezone(req.timezone().trim());
        }
        cafe.setStatus(req.status() != null ? req.status() : (isNew ? EntityStatus.ACTIVE : cafe.getStatus()));

        // Sanitize feature_config so Franchise Admin never enables a module disabled by Master Admin plan
        Map<String, Object> sanitizedFeatures = new LinkedHashMap<>();
        if (req.featureConfig() != null) {
            for (Map.Entry<String, Boolean> e : req.featureConfig().entrySet()) {
                boolean allowed = tenantAuth.hasFranchiseFeature(franchiseId, e.getKey());
                sanitizedFeatures.put(e.getKey(), allowed && Boolean.TRUE.equals(e.getValue()));
            }
        }
        cafe.setFeatureConfig(sanitizedFeatures);

        CafeEntity saved = cafeRepository.save(cafe);

        // Merge branding into cafe_settings safely (never wipes qr_card_config)
        if (req.branding() != null && !req.branding().isEmpty()) {
            cafeSettingsRepository.findByCafeId(saved.getId()).ifPresent(cs -> applyBrandingToSettings(cs, req.branding(), false));
        }

        recordFranchiseLog(franchiseId, saved.getId(), isNew ? "CAFE_CREATED" : "CAFE_UPDATED", saved.getId().toString(), Map.of("name", saved.getName()));
        return toCafeDto(saved);
    }

    @Transactional
    public CafeDto updateCafeStatus(UUID franchiseId, UUID cafeId, EntityStatus status) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .filter(c -> c.getFranchiseId().equals(franchiseId))
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found in this franchise."));
        cafe.setStatus(status);
        cafe.setArchivedAt(status == EntityStatus.ARCHIVED ? Instant.now() : null);
        CafeEntity saved = cafeRepository.save(cafe);
        recordFranchiseLog(franchiseId, cafeId, "CAFE_STATUS_UPDATED", cafeId.toString(), Map.of("status", status.name()));
        return toCafeDto(saved);
    }

    @Transactional
    public Map<String, Object> updateBranding(UUID franchiseId, FranchiseBrandingUpdateRequest req) {
        FranchiseEntity franchise = franchiseRepository.findById(franchiseId)
                .orElseThrow(() -> new ResourceNotFoundException("Franchise not found."));

        Map<String, Object> merged = new LinkedHashMap<>(
                franchise.getBrandingConfig() != null ? franchise.getBrandingConfig() : Map.of()
        );
        merged.putAll(req.brandingConfig());
        franchise.setBrandingConfig(merged);
        if (req.logoUrl() != null) {
            franchise.setLogoUrl(trimOrNull(req.logoUrl()));
        }
        franchiseRepository.save(franchise);

        if (req.applyToCafes()) {
            for (CafeEntity cafe : cafeRepository.findByFranchiseIdOrderByCreatedAtDesc(franchiseId)) {
                cafeSettingsRepository.findByCafeId(cafe.getId())
                        .ifPresent(cs -> applyBrandingToSettings(cs, merged, true));
            }
        }

        recordFranchiseLog(franchiseId, null, "FRANCHISE_BRANDING_UPDATED", franchiseId.toString(), Map.of("appliedToCafes", req.applyToCafes()));
        return Map.of("success", true, "branding_config", merged);
    }

    private void applyBrandingToSettings(CafeSettingsEntity cs, Map<String, Object> b, boolean resetWelcomeOverride) {
        if (str(b, "primary_color") != null) cs.setPrimaryColor(str(b, "primary_color"));
        if (str(b, "secondary_color") != null) cs.setSecondaryColor(str(b, "secondary_color"));
        if (str(b, "background_color") != null) cs.setBackgroundColor(str(b, "background_color"));
        if (str(b, "accent_color") != null) cs.setAccentColor(str(b, "accent_color"));
        if (str(b, "highlight_color") != null) cs.setHighlightColor(str(b, "highlight_color"));
        if (str(b, "tagline") != null) cs.setTagline(str(b, "tagline"));
        if (b.containsKey("welcome_enabled") && b.get("welcome_enabled") != null) {
            cs.setWelcomeEnabled(Boolean.parseBoolean(String.valueOf(b.get("welcome_enabled"))));
        }
        if (resetWelcomeOverride) {
            cs.setWelcomeCustomOverride(false);
        }
        if (str(b, "welcome_heading") != null) cs.setWelcomeHeading(str(b, "welcome_heading"));
        if (str(b, "welcome_subtitle") != null) cs.setWelcomeSubtitle(str(b, "welcome_subtitle"));
        if (str(b, "welcome_message") != null) cs.setWelcomeMessage(str(b, "welcome_message"));
        if (str(b, "font_preference") != null) cs.setFontPreference(str(b, "font_preference"));
        if (str(b, "welcome_animation_style") != null) cs.setAnimationStyle(str(b, "welcome_animation_style"));
        if (b.get("welcome_duration_seconds") != null) {
            try {
                BigDecimal dur = new BigDecimal(String.valueOf(b.get("welcome_duration_seconds")));
                if (dur.compareTo(new BigDecimal("1.0")) < 0) dur = new BigDecimal("1.0");
                if (dur.compareTo(new BigDecimal("8.0")) > 0) dur = new BigDecimal("8.0");
                cs.setAnimationDuration(dur);
            } catch (NumberFormatException ignored) {
                // retain existing duration
            }
        }
        if (str(b, "paper_color") != null) {
            Map<String, Object> qrCfg = new LinkedHashMap<>(cs.getQrCardConfig() != null ? cs.getQrCardConfig() : Map.of());
            qrCfg.put("paper_color", str(b, "paper_color"));
            cs.setQrCardConfig(qrCfg);
        }
        cafeSettingsRepository.save(cs);
    }

    CafeDto toCafeDto(CafeEntity c) {
        CafeSettingsEntity cs = cafeSettingsRepository.findByCafeId(c.getId()).orElse(null);
        List<CafeDto.CafeAdminSummary> admins = new ArrayList<>();
        for (CafeMemberEntity cm : cafeMemberRepository.findByCafeIdOrderByCreatedAtAsc(c.getId())) {
            if (cm.isActive() && cm.getRole() == AppRole.cafe_admin) {
                ProfileEntity p = profileRepository.findById(cm.getUserId()).orElse(null);
                if (p != null) {
                    admins.add(new CafeDto.CafeAdminSummary(p.getId(), p.getEmail(), p.getFullName(), cm.getRole().name(), p.isActive()));
                }
            }
        }
        return new CafeDto(
                c.getId(),
                c.getFranchiseId(),
                c.getName(),
                c.getCafeCode(),
                c.getPublicCode(),
                c.getLogoUrl(),
                c.getAddress(),
                c.getContactNumber(),
                c.getWhatsappNumber(),
                c.getOpeningHours(),
                c.getTimezone(),
                c.getStatus().name(),
                c.getFeatureConfig() != null ? c.getFeatureConfig() : Map.of(),
                cs != null ? new CafeDto.SettingsSummary(cs.getPrimaryColor(), cs.getAccentColor(), cs.getHighlightColor(), cs.getTagline(), cs.getQrCardConfig()) : null,
                admins,
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }

    private void recordFranchiseLog(UUID franchiseId, UUID cafeId, String action, String entityId, Map<String, Object> details) {
        TenantPrincipal p = tenantAuth.currentPrincipal().orElse(null);
        AppRole role = p != null && p.masterAdmin() ? AppRole.master_admin : AppRole.franchise_admin;
        activityLogService.record(
                p != null ? p.userId() : null,
                p != null ? p.email() : null,
                role,
                franchiseId,
                cafeId,
                action,
                "cafes",
                entityId,
                details
        );
    }

    private String str(Map<String, Object> m, String key) {
        Object v = m.get(key);
        if (v == null) return null;
        String s = String.valueOf(v).trim();
        return s.isEmpty() ? null : s;
    }

    private String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
