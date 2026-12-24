package com.cafora.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.dto.CafeDetailsResponse;
import com.cafora.backend.dto.CafeDto;
import com.cafora.backend.dto.CafeSettingsUpdateRequest;
import com.cafora.backend.dto.CafeUpsertRequest;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.PlatformWelcomeSettingsEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlatformWelcomeSettingsRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.security.TenantPrincipal;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

class FranchiseAndCafeSettingsServiceTest {

    @Test
    void clampsCafeFeatureConfigToFranchisePlan() {
        UUID franchiseId = UUID.randomUUID();
        FranchiseRepository franchiseRepo = mock(FranchiseRepository.class);
        CafeRepository cafeRepo = mock(CafeRepository.class);
        CafeSettingsRepository settingsRepo = mock(CafeSettingsRepository.class);
        CafeMemberRepository memberRepo = mock(CafeMemberRepository.class);
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);

        FranchiseService service = new FranchiseService(
                franchiseRepo, cafeRepo, settingsRepo, memberRepo,
                mock(ProfileRepository.class), tenantAuth, mock(ActivityLogService.class), mock(JdbcTemplate.class)
        );

        FranchiseEntity fran = new FranchiseEntity();
        ReflectionTestUtils.setField(fran, "id", franchiseId);
        when(franchiseRepo.findById(franchiseId)).thenReturn(Optional.of(fran));
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(
                new TenantPrincipal(UUID.randomUUID(), "fran@a.test", false, Set.of(franchiseId), Set.of())
        ));
        when(tenantAuth.hasFranchiseFeature(franchiseId, "loyalty_rewards")).thenReturn(false);
        when(tenantAuth.hasFranchiseFeature(franchiseId, "qr_ordering")).thenReturn(true);
        when(cafeRepo.save(any(CafeEntity.class))).thenAnswer(inv -> {
            CafeEntity c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
            return c;
        });
        when(settingsRepo.findByCafeId(any())).thenReturn(Optional.empty());
        when(memberRepo.findByCafeIdOrderByCreatedAtAsc(any())).thenReturn(List.of());

        CafeUpsertRequest req = new CafeUpsertRequest(
                "Downtown Cafora", "CAF01", "downtown-cafora", null, "Main St",
                "9876543210", null, "09:00 AM - 10:00 PM", "Asia/Kolkata", EntityStatus.ACTIVE,
                Map.of("loyalty_rewards", true, "qr_ordering", true), null
        );

        CafeDto dto = service.saveCafe(franchiseId, null, req);

        assertThat(dto.featureConfig()).containsEntry("loyalty_rewards", false);
        assertThat(dto.featureConfig()).containsEntry("qr_ordering", true);
    }

    @Test
    void mergesQrCardConfigWithoutWipingExistingKeys() {
        UUID franchiseId = UUID.randomUUID();
        UUID cafeId = UUID.randomUUID();
        CafeRepository cafeRepo = mock(CafeRepository.class);
        CafeSettingsRepository settingsRepo = mock(CafeSettingsRepository.class);
        FranchiseRepository franchiseRepo = mock(FranchiseRepository.class);
        PlatformWelcomeSettingsRepository welcomeRepo = mock(PlatformWelcomeSettingsRepository.class);
        FranchiseService franchiseService = mock(FranchiseService.class);
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);

        CafeSettingsService service = new CafeSettingsService(
                cafeRepo, settingsRepo, franchiseRepo, welcomeRepo, franchiseService, mock(ActivityLogService.class), tenantAuth
        );

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeId);
        cafe.setFranchiseId(franchiseId);
        CafeSettingsEntity settings = new CafeSettingsEntity();
        ReflectionTestUtils.setField(settings, "cafeId", cafeId);
        ReflectionTestUtils.setField(settings, "franchiseId", franchiseId);
        settings.setQrCardConfig(new LinkedHashMap<>(Map.of("paper_color", "#fffaf0", "show_logo", true)));

        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));
        when(settingsRepo.findByCafeId(cafeId)).thenReturn(Optional.of(settings));
        when(franchiseRepo.findById(franchiseId)).thenReturn(Optional.empty());
        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.WELCOME_SCREEN)).thenReturn(false);
        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.ADVANCED_QR_CUSTOMIZATION)).thenReturn(true);
        when(franchiseService.toCafeDto(cafe)).thenReturn(mock(CafeDto.class));

        CafeSettingsUpdateRequest req = new CafeSettingsUpdateRequest(
                null,
                new CafeSettingsUpdateRequest.SettingsUpdates(
                        "Fresh Brew", null, null, null, null, null, null,
                        null, null, null, null, null, null, null, null, null, null,
                        "Scan to Order", null, null,
                        Map.of("border_style", "double"),
                        null, null
                )
        );

        CafeDetailsResponse res = service.update(cafeId, req);

        assertThat(res.settings().qrCardConfig()).containsEntry("paper_color", "#fffaf0");
        assertThat(res.settings().qrCardConfig()).containsEntry("show_logo", true);
        assertThat(res.settings().qrCardConfig()).containsEntry("border_style", "double");
        assertThat(res.settings().qrHeadline()).isEqualTo("Scan to Order");
    }

    @Test
    void restoresWelcomeDefaultsFromFranchiseAndPlatformFallback() {
        UUID franchiseId = UUID.randomUUID();
        UUID cafeId = UUID.randomUUID();
        CafeRepository cafeRepo = mock(CafeRepository.class);
        CafeSettingsRepository settingsRepo = mock(CafeSettingsRepository.class);
        FranchiseRepository franchiseRepo = mock(FranchiseRepository.class);
        PlatformWelcomeSettingsRepository welcomeRepo = mock(PlatformWelcomeSettingsRepository.class);
        FranchiseService franchiseService = mock(FranchiseService.class);

        CafeSettingsService service = new CafeSettingsService(
                cafeRepo, settingsRepo, franchiseRepo, welcomeRepo, franchiseService,
                mock(ActivityLogService.class), mock(TenantAuthorizationService.class)
        );

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeId);
        cafe.setFranchiseId(franchiseId);
        CafeSettingsEntity settings = new CafeSettingsEntity();
        ReflectionTestUtils.setField(settings, "cafeId", cafeId);
        ReflectionTestUtils.setField(settings, "franchiseId", franchiseId);
        settings.setWelcomeCustomOverride(true);
        settings.setWelcomeHeading("Custom Heading");

        FranchiseEntity franchise = new FranchiseEntity();
        ReflectionTestUtils.setField(franchise, "id", franchiseId);
        franchise.setBrandingConfig(Map.of(
                "welcome_heading", "Franchise Welcome",
                "primary_color", "#332211"
        ));

        PlatformWelcomeSettingsEntity platform = new PlatformWelcomeSettingsEntity();
        platform.setWelcomeEnabled(true);
        platform.setDefaultHeading("Platform Welcome");
        platform.setDefaultSubtitle("Platform Sub");
        platform.setDefaultMessage("Enjoy!");
        platform.setDefaultAnimationStyle("minimal");
        platform.setDefaultDurationSeconds(new BigDecimal("2.5"));
        platform.setDefaultPrimaryColor("#000000");
        platform.setDefaultSecondaryColor("#444444");
        platform.setDefaultBackgroundColor("#ffffff");
        platform.setDefaultAccentColor("#ff9900");

        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));
        when(settingsRepo.findByCafeId(cafeId)).thenReturn(Optional.of(settings));
        when(franchiseRepo.findById(franchiseId)).thenReturn(Optional.of(franchise));
        when(welcomeRepo.findById(Boolean.TRUE)).thenReturn(Optional.of(platform));
        when(franchiseService.toCafeDto(cafe)).thenReturn(mock(CafeDto.class));

        CafeDetailsResponse res = service.restoreWelcomeDefaults(cafeId);

        assertThat(res.settings().welcomeCustomOverride()).isFalse();
        assertThat(res.settings().welcomeHeading()).isEqualTo("Franchise Welcome");
        assertThat(res.settings().welcomeSubtitle()).isEqualTo("Platform Sub");
        assertThat(res.settings().primaryColor()).isEqualTo("#332211");
    }
}
