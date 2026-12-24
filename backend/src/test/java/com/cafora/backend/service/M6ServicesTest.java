package com.cafora.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

class M6ServicesTest {

    @Test
    void rewardsServiceBlocksNonPendingAndExpiredCampaignApprovals() {
        UUID cafeId = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.REWARDS)).thenReturn(true);

        RewardsService service = new RewardsService(
                mock(CafeRepository.class), tenantAuth, mock(ActivityLogService.class), jdbc
        );

        when(jdbc.queryForList(anyString(), eq(reqId), eq(cafeId))).thenReturn(List.of(Map.of(
                "req_status", "APPROVED",
                "reward_active", true
        )));
        assertThatThrownBy(() -> service.approveRequest(cafeId, reqId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("ALREADY_PROCESSED"));

        when(jdbc.queryForList(anyString(), eq(reqId), eq(cafeId))).thenReturn(List.of(Map.of(
                "req_status", "PENDING",
                "reward_active", true,
                "expiry_date", Timestamp.from(Instant.now().minusSeconds(3600))
        )));
        assertThatThrownBy(() -> service.approveRequest(cafeId, reqId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("CAMPAIGN_EXPIRED"));
    }

    @Test
    void rewardsServiceBlocksRedeemWhenNotUnlocked() {
        UUID cafeId = UUID.randomUUID();
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.REWARDS)).thenReturn(true);
        when(jdbc.queryForList(anyString(), eq(cafeId), eq("9876543210")))
                .thenReturn(List.of(Map.of("status", "ACTIVE")));

        RewardsService service = new RewardsService(
                mock(CafeRepository.class), tenantAuth, mock(ActivityLogService.class), jdbc
        );

        assertThatThrownBy(() -> service.redeemCustomerReward(cafeId, "+91 98765 43210"))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("NOT_UNLOCKED"));
    }

    @Test
    void salesReportRejectsInvalidDateRangeAndDisabledFeature() {
        UUID cafeId = UUID.randomUUID();
        CafeRepository cafeRepo = mock(CafeRepository.class);
        CafeSettingsRepository settingsRepo = mock(CafeSettingsRepository.class);
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);

        SalesReportService service = new SalesReportService(cafeRepo, settingsRepo, tenantAuth, jdbc);

        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.SALES_REPORTS)).thenReturn(false);
        assertThatThrownBy(() -> service.generateReport(cafeId, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));

        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.SALES_REPORTS)).thenReturn(true);
        CafeEntity cafe = new CafeEntity();
        cafe.setTimezone("Asia/Kolkata");
        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));
        when(settingsRepo.findByCafeId(cafeId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.generateReport(cafeId, LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 10)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_DATE_RANGE"));
    }
}
