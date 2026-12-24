package com.cafora.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.cafora.backend.dto.FranchiseDto;
import com.cafora.backend.dto.FranchiseUpsertRequest;
import com.cafora.backend.dto.MasterAnalyticsDto;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseModelEntity;
import com.cafora.backend.exception.ApiException;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.test.util.ReflectionTestUtils;

class MasterServiceTest {

    private FranchiseRepository franchiseRepository;
    private FranchiseModelRepository modelRepository;
    private CafeRepository cafeRepository;
    private FranchiseMemberRepository franchiseMemberRepository;
    private TenantAuthorizationService tenantAuth;
    private JdbcTemplate jdbcTemplate;
    private MasterService service;

    @BeforeEach
    void setUp() {
        franchiseRepository = mock(FranchiseRepository.class);
        modelRepository = mock(FranchiseModelRepository.class);
        cafeRepository = mock(CafeRepository.class);
        franchiseMemberRepository = mock(FranchiseMemberRepository.class);
        tenantAuth = mock(TenantAuthorizationService.class);
        jdbcTemplate = mock(JdbcTemplate.class);

        service = new MasterService(
                franchiseRepository,
                modelRepository,
                mock(FeatureModuleRepository.class),
                mock(PlanFeatureRepository.class),
                franchiseMemberRepository,
                cafeRepository,
                mock(ProfileRepository.class),
                mock(PlatformWelcomeSettingsRepository.class),
                mock(ActivityLogService.class),
                tenantAuth,
                jdbcTemplate
        );
    }

    @Test
    void mergesBrandingConfigWithoutWipingExistingWelcomeKeys() {
        UUID franchiseId = UUID.randomUUID();
        UUID modelId = UUID.randomUUID();
        FranchiseModelEntity model = new FranchiseModelEntity();
        ReflectionTestUtils.setField(model, "id", modelId);
        model.setName("Pro");
        model.setCode("pro");

        FranchiseEntity existing = new FranchiseEntity();
        ReflectionTestUtils.setField(existing, "id", franchiseId);
        existing.setModelId(modelId);
        existing.setStatus(EntityStatus.ACTIVE);
        existing.setBrandingConfig(new LinkedHashMap<>(Map.of(
                "welcome_heading", "Welcome to Cafora",
                "primary_color", "#111111"
        )));

        when(modelRepository.findById(modelId)).thenReturn(Optional.of(model));
        when(franchiseRepository.findById(franchiseId)).thenReturn(Optional.of(existing));
        when(franchiseRepository.save(any(FranchiseEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(franchiseMemberRepository.findByFranchiseIdAndIsActiveTrue(franchiseId)).thenReturn(List.of());
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(
                new TenantPrincipal(UUID.randomUUID(), "master@cafora.test", true, Set.of(), Set.of())
        ));

        FranchiseUpsertRequest req = new FranchiseUpsertRequest(
                "Cafora India", "CAFIND", null, "Owner", "owner@cafora.test", "9999999999",
                "Pune", modelId, EntityStatus.ACTIVE, null, Map.of("primary_color", "#224466")
        );

        FranchiseDto dto = service.saveFranchise(franchiseId, req);

        assertThat(dto.brandingConfig()).containsEntry("welcome_heading", "Welcome to Cafora");
        assertThat(dto.brandingConfig()).containsEntry("primary_color", "#224466");
    }

    @Test
    void blocksDeleteOfSystemAndInUseModels() {
        UUID systemModelId = UUID.randomUUID();
        FranchiseModelEntity systemModel = new FranchiseModelEntity();
        ReflectionTestUtils.setField(systemModel, "id", systemModelId);
        systemModel.setCode("starter");
        ReflectionTestUtils.setField(systemModel, "isSystem", true);
        when(modelRepository.findById(systemModelId)).thenReturn(Optional.of(systemModel));

        assertThatThrownBy(() -> service.deleteModel(systemModelId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));

        UUID customModelId = UUID.randomUUID();
        FranchiseModelEntity customModel = new FranchiseModelEntity();
        ReflectionTestUtils.setField(customModel, "id", customModelId);
        customModel.setCode("enterprise_custom");
        ReflectionTestUtils.setField(customModel, "isSystem", false);
        when(modelRepository.findById(customModelId)).thenReturn(Optional.of(customModel));
        when(franchiseRepository.countByModelId(customModelId)).thenReturn(2L);

        assertThatThrownBy(() -> service.deleteModel(customModelId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.CONFLICT));

        verify(modelRepository, never()).delete(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void analyticsDeduplicatesTotalAdminsWithUnionQuery() {
        when(franchiseRepository.countByStatusNot(EntityStatus.ARCHIVED)).thenReturn(3L);
        when(franchiseRepository.countByStatus(EntityStatus.ACTIVE)).thenReturn(2L);
        when(franchiseRepository.countByStatus(EntityStatus.SUSPENDED)).thenReturn(1L);
        when(jdbcTemplate.queryForObject(anyString(), eq(Long.class))).thenReturn(4L);
        when(jdbcTemplate.queryForObject(anyString(), eq(BigDecimal.class))).thenReturn(new BigDecimal("1250.00"));
        when(jdbcTemplate.query(anyString(), any(RowMapper.class))).thenReturn(List.of());

        MasterAnalyticsDto dto = service.getAnalytics();

        assertThat(dto.summary().totalFranchises()).isEqualTo(3L);
        assertThat(dto.summary().overallSales()).isEqualByComparingTo("1250.00");

        ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);
        verify(jdbcTemplate).queryForObject(contains("UNION"), eq(Long.class));
        verify(jdbcTemplate, org.mockito.Mockito.atLeastOnce()).queryForObject(sqlCaptor.capture(), eq(Long.class));
        assertThat(sqlCaptor.getAllValues()).anyMatch(sql -> sql.contains("franchise_members") && sql.contains("UNION") && sql.contains("cafe_members"));
    }
}
