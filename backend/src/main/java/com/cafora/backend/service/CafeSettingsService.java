package com.cafora.backend.service;

import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.dto.ActivityLogDto;
import com.cafora.backend.dto.CafeDetailsResponse;
import com.cafora.backend.dto.CafeSettingsUpdateRequest;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.PlatformWelcomeSettingsEntity;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlatformWelcomeSettingsRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CafeSettingsService {

    private final CafeRepository cafeRepository;
    private final CafeSettingsRepository settingsRepository;
    private final FranchiseRepository franchiseRepository;
    private final PlatformWelcomeSettingsRepository welcomeRepository;
    private final FranchiseService franchiseService;
    private final ActivityLogService activityLogService;
    private final TenantAuthorizationService tenantAuth;

    public CafeSettingsService(
            CafeRepository cafeRepository,
            CafeSettingsRepository settingsRepository,
            FranchiseRepository franchiseRepository,
            PlatformWelcomeSettingsRepository welcomeRepository,
            FranchiseService franchiseService,
            ActivityLogService activityLogService,
            TenantAuthorizationService tenantAuth
    ) {
        this.cafeRepository = cafeRepository;
        this.settingsRepository = settingsRepository;
        this.franchiseRepository = franchiseRepository;
        this.welcomeRepository = welcomeRepository;
        this.franchiseService = franchiseService;
        this.activityLogService = activityLogService;
        this.tenantAuth = tenantAuth;
    }

    @Transactional(readOnly = true)
    public CafeDetailsResponse getDetails(UUID cafeId) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
        CafeSettingsEntity settings = settingsRepository.findByCafeId(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe settings not found."));
        FranchiseEntity franchise = franchiseRepository.findById(cafe.getFranchiseId()).orElse(null);

        Map<String, Object> fb = franchise != null && franchise.getBrandingConfig() != null
                ? franchise.getBrandingConfig()
                : Map.of();

        return new CafeDetailsResponse(
                franchiseService.toCafeDto(cafe),
                toDto(settings),
                fb
        );
    }

    @Transactional
    public CafeDetailsResponse update(UUID cafeId, CafeSettingsUpdateRequest req) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
        CafeSettingsEntity s = settingsRepository.findByCafeId(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe settings not found."));

        if (req.cafe() != null) {
            var cu = req.cafe();
            if (cu.name() != null && !cu.name().isBlank()) cafe.setName(cu.name().trim());
            if (cu.logoUrl() != null) cafe.setLogoUrl(trimOrNull(cu.logoUrl()));
            if (cu.address() != null) cafe.setAddress(trimOrNull(cu.address()));
            if (cu.contactNumber() != null) cafe.setContactNumber(trimOrNull(cu.contactNumber()));
            if (cu.whatsappNumber() != null) cafe.setWhatsappNumber(trimOrNull(cu.whatsappNumber()));
            if (cu.openingHours() != null) cafe.setOpeningHours(trimOrNull(cu.openingHours()));
            cafeRepository.save(cafe);
        }

        if (req.settings() != null) {
            var su = req.settings();
            if (su.tagline() != null) s.setTagline(su.tagline().trim());
            if (su.currencySymbol() != null && !su.currencySymbol().isBlank()) s.setCurrencySymbol(su.currencySymbol().trim());
            if (su.primaryColor() != null) s.setPrimaryColor(su.primaryColor());
            if (su.secondaryColor() != null) s.setSecondaryColor(su.secondaryColor());
            if (su.backgroundColor() != null) s.setBackgroundColor(su.backgroundColor());
            if (su.accentColor() != null) s.setAccentColor(su.accentColor());
            if (su.highlightColor() != null) s.setHighlightColor(su.highlightColor());
            if (su.soundAlarmEnabled() != null) s.setSoundAlarmEnabled(su.soundAlarmEnabled());

            if (tenantAuth.hasCafeFeature(cafeId, FeatureKeys.WELCOME_SCREEN)) {
                if (su.welcomeEnabled() != null) s.setWelcomeEnabled(su.welcomeEnabled());
                if (su.welcomeCustomOverride() != null) s.setWelcomeCustomOverride(su.welcomeCustomOverride());
                if (su.welcomeHeading() != null) s.setWelcomeHeading(su.welcomeHeading().trim());
                if (su.welcomeSubtitle() != null) s.setWelcomeSubtitle(su.welcomeSubtitle().trim());
                if (su.welcomeMessage() != null) s.setWelcomeMessage(su.welcomeMessage().trim());
                if (su.welcomeLogoUrl() != null) s.setWelcomeLogoUrl(trimOrNull(su.welcomeLogoUrl()));
                if (su.welcomeBackgroundImageUrl() != null) s.setWelcomeBackgroundImageUrl(trimOrNull(su.welcomeBackgroundImageUrl()));
                if (su.fontPreference() != null) s.setFontPreference(su.fontPreference());
                if (su.animationStyle() != null) s.setAnimationStyle(su.animationStyle());
                if (su.animationDuration() != null) s.setAnimationDuration(clamp(su.animationDuration(), new BigDecimal("1.0"), new BigDecimal("8.0")));
            }

            if (tenantAuth.hasCafeFeature(cafeId, FeatureKeys.ADVANCED_QR_CUSTOMIZATION)) {
                if (su.qrHeadline() != null) s.setQrHeadline(su.qrHeadline().trim());
                if (su.qrSubheadline() != null) s.setQrSubheadline(su.qrSubheadline().trim());
                if (su.qrFooterText() != null) s.setQrFooterText(su.qrFooterText().trim());
            }

            // Safe JSONB merges (fixes existing overwrite bug)
            if (su.qrCardConfig() != null) {
                Map<String, Object> mergedQr = new LinkedHashMap<>(s.getQrCardConfig() != null ? s.getQrCardConfig() : Map.of());
                mergedQr.putAll(su.qrCardConfig());
                s.setQrCardConfig(mergedQr);
            }
            if (su.customerSettings() != null) {
                Map<String, Object> mergedCust = new LinkedHashMap<>(s.getCustomerSettings() != null ? s.getCustomerSettings() : Map.of());
                mergedCust.putAll(su.customerSettings());
                s.setCustomerSettings(mergedCust);
            }
            settingsRepository.save(s);
        }

        return getDetails(cafeId);
    }

    @Transactional
    public CafeDetailsResponse restoreWelcomeDefaults(UUID cafeId) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
        CafeSettingsEntity s = settingsRepository.findByCafeId(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe settings not found."));
        FranchiseEntity franchise = franchiseRepository.findById(cafe.getFranchiseId()).orElse(null);
        Map<String, Object> fb = franchise != null && franchise.getBrandingConfig() != null ? franchise.getBrandingConfig() : Map.of();
        PlatformWelcomeSettingsEntity platform = welcomeRepository.findById(Boolean.TRUE).orElseGet(PlatformWelcomeSettingsEntity::new);

        s.setWelcomeEnabled(bool(fb, "welcome_enabled", platform.isWelcomeEnabled()));
        s.setWelcomeCustomOverride(false);
        s.setWelcomeHeading(pick(fb, "welcome_heading", platform.getDefaultHeading()));
        s.setWelcomeSubtitle(pick(fb, "welcome_subtitle", platform.getDefaultSubtitle()));
        s.setWelcomeMessage(pick(fb, "welcome_message", platform.getDefaultMessage()));
        s.setWelcomeLogoUrl(null);
        s.setWelcomeBackgroundImageUrl(null);
        s.setPrimaryColor(pick(fb, "primary_color", platform.getDefaultPrimaryColor()));
        s.setSecondaryColor(pick(fb, "secondary_color", platform.getDefaultSecondaryColor()));
        s.setBackgroundColor(pick(fb, "background_color", platform.getDefaultBackgroundColor()));
        s.setAccentColor(pick(fb, "accent_color", platform.getDefaultAccentColor()));
        s.setHighlightColor(pick(fb, "highlight_color", "#f4b400"));
        s.setFontPreference(pick(fb, "font_preference", "display"));
        s.setAnimationStyle(pick(fb, "welcome_animation_style", platform.getDefaultAnimationStyle()));
        s.setAnimationDuration(clamp(decimal(fb, "welcome_duration_seconds", platform.getDefaultDurationSeconds()), new BigDecimal("1.0"), new BigDecimal("8.0")));
        settingsRepository.save(s);

        return getDetails(cafeId);
    }

    @Transactional(readOnly = true)
    public List<ActivityLogDto> listCafeActivityLogs(UUID cafeId, int limit) {
        return activityLogService.listCafeLogs(cafeId, limit);
    }

    private CafeDetailsResponse.CafeSettingsDto toDto(CafeSettingsEntity s) {
        return new CafeDetailsResponse.CafeSettingsDto(
                s.getId(), s.getFranchiseId(), s.getCafeId(), s.getTagline(), s.getCurrencySymbol(),
                s.getPrimaryColor(), s.getSecondaryColor(), s.getBackgroundColor(), s.getAccentColor(), s.getHighlightColor(),
                s.isWelcomeEnabled(), s.isWelcomeCustomOverride(), s.getWelcomeHeading(), s.getWelcomeSubtitle(), s.getWelcomeMessage(),
                s.getWelcomeLogoUrl(), s.getWelcomeBackgroundImageUrl(), s.getFontPreference(), s.getAnimationStyle(), s.getAnimationDuration(),
                s.getQrHeadline(), s.getQrSubheadline(), s.getQrFooterText(),
                s.getQrCardConfig() != null ? s.getQrCardConfig() : Map.of(),
                s.getCustomerSettings() != null ? s.getCustomerSettings() : Map.of(),
                s.isSoundAlarmEnabled()
        );
    }

    private String pick(Map<String, Object> m, String key, String fallback) {
        Object v = m.get(key);
        if (v == null) return fallback;
        String s = String.valueOf(v).trim();
        return s.isEmpty() ? fallback : s;
    }

    private boolean bool(Map<String, Object> m, String key, boolean fallback) {
        Object v = m.get(key);
        return v == null ? fallback : Boolean.parseBoolean(String.valueOf(v));
    }

    private BigDecimal decimal(Map<String, Object> m, String key, BigDecimal fallback) {
        Object v = m.get(key);
        if (v == null) return fallback;
        try { return new BigDecimal(String.valueOf(v)); } catch (NumberFormatException ex) { return fallback; }
    }

    private BigDecimal clamp(BigDecimal val, BigDecimal min, BigDecimal max) {
        if (val.compareTo(min) < 0) return min;
        if (val.compareTo(max) > 0) return max;
        return val;
    }

    private String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
