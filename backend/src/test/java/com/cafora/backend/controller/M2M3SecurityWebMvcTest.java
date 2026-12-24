package com.cafora.backend.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cafora.backend.config.CaforaProperties;
import com.cafora.backend.config.CorsConfig;
import com.cafora.backend.config.SecurityConfig;
import com.cafora.backend.dto.MasterAnalyticsDto;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseMemberEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.FeatureModuleRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.FranchiseModelRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.PlanFeatureRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.repository.UserRoleRepository;
import com.cafora.backend.security.SupabaseJwtAuthenticationConverter;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.service.CafeSettingsService;
import com.cafora.backend.service.FranchiseService;
import com.cafora.backend.service.MasterService;
import com.cafora.backend.service.UserProvisioningService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = {
        MasterController.class,
        FranchiseController.class,
        CafeSettingsController.class,
        StaffController.class
})
@Import({
        SecurityConfig.class,
        CorsConfig.class,
        SupabaseJwtAuthenticationConverter.class,
        TenantAuthorizationService.class
})
@EnableConfigurationProperties(CaforaProperties.class)
class M2M3SecurityWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean private JwtDecoder jwtDecoder;
    @MockitoBean private MasterService masterService;
    @MockitoBean private FranchiseService franchiseService;
    @MockitoBean private CafeSettingsService cafeSettingsService;
    @MockitoBean private UserProvisioningService provisioningService;
    @MockitoBean private ProfileRepository profileRepository;
    @MockitoBean private UserRoleRepository userRoleRepository;
    @MockitoBean private FranchiseMemberRepository franchiseMemberRepository;
    @MockitoBean private FranchiseRepository franchiseRepository;
    @MockitoBean private CafeMemberRepository cafeMemberRepository;
    @MockitoBean private CafeRepository cafeRepository;
    @MockitoBean private FeatureModuleRepository featureModuleRepository;
    @MockitoBean private PlanFeatureRepository planFeatureRepository;

    private Jwt mockJwt(String token, UUID userId) {
        Jwt jwt = Jwt.withTokenValue(token)
                .header("alg", "HS256")
                .subject(userId.toString())
                .audience(List.of("authenticated"))
                .issuedAt(Instant.now().minusSeconds(10))
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        when(jwtDecoder.decode(token)).thenReturn(jwt);

        ProfileEntity profile = mock(ProfileEntity.class);
        when(profile.isActive()).thenReturn(true);
        when(profile.getEmail()).thenReturn("user@cafora.test");
        when(profileRepository.findById(userId)).thenReturn(Optional.of(profile));
        return jwt;
    }

    @Test
    void nonMasterAdminGets403OnMasterEndpoints() throws Exception {
        UUID userId = UUID.randomUUID();
        mockJwt("fran-token", userId);
        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin)).thenReturn(false);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/master/analytics").header("Authorization", "Bearer fran-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void masterAdminGets200OnMasterAnalytics() throws Exception {
        UUID userId = UUID.randomUUID();
        mockJwt("master-token", userId);
        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin)).thenReturn(true);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());
        when(masterService.getAnalytics()).thenReturn(new MasterAnalyticsDto(
                new MasterAnalyticsDto.Summary(1, 1, 0, 2, 2, 3, 10, BigDecimal.TEN),
                List.of()
        ));

        mockMvc.perform(get("/api/v1/master/analytics").header("Authorization", "Bearer master-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.totalFranchises").value(1));
    }

    @Test
    void crossFranchiseAdminGets403OnOtherFranchiseCafes() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID franchiseB = UUID.randomUUID();
        mockJwt("fran-a-token", userId);

        FranchiseMemberEntity fm = new FranchiseMemberEntity();
        fm.setFranchiseId(franchiseA);
        fm.setUserId(userId);
        fm.setActive(true);

        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin)).thenReturn(false);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of(fm));
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/franchises/" + franchiseB + "/cafes").header("Authorization", "Bearer fran-a-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void staffWithoutSettingsPermissionGets403OnPutSettings() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID cafeA = UUID.randomUUID();
        mockJwt("staff-token", userId);

        FranchiseEntity fran = new FranchiseEntity();
        ReflectionTestUtils.setField(fran, "id", franchiseA);
        fran.setStatus(EntityStatus.ACTIVE);
        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeA);
        cafe.setFranchiseId(franchiseA);
        cafe.setStatus(EntityStatus.ACTIVE);

        CafeMemberEntity cm = new CafeMemberEntity();
        cm.setCafeId(cafeA);
        cm.setFranchiseId(franchiseA);
        cm.setUserId(userId);
        cm.setRole(AppRole.staff);
        cm.setActive(true);
        cm.setPermissions(Map.of("orders", true, "settings", false));

        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin)).thenReturn(false);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of(cm));
        when(cafeMemberRepository.findByCafeIdAndUserIdAndIsActiveTrue(cafeA, userId)).thenReturn(Optional.of(cm));
        when(cafeRepository.findById(cafeA)).thenReturn(Optional.of(cafe));
        when(franchiseRepository.findById(franchiseA)).thenReturn(Optional.of(fran));

        mockMvc.perform(put("/api/v1/cafes/" + cafeA + "/settings")
                        .header("Authorization", "Bearer staff-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void staffEvenWithSettingsPermissionGets403OnCafeActivityLogs() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID franchiseA = UUID.randomUUID();
        UUID cafeA = UUID.randomUUID();
        mockJwt("staff-settings-token", userId);

        FranchiseEntity fran = new FranchiseEntity();
        ReflectionTestUtils.setField(fran, "id", franchiseA);
        fran.setStatus(EntityStatus.ACTIVE);
        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeA);
        cafe.setFranchiseId(franchiseA);
        cafe.setStatus(EntityStatus.ACTIVE);

        CafeMemberEntity cm = new CafeMemberEntity();
        cm.setCafeId(cafeA);
        cm.setFranchiseId(franchiseA);
        cm.setUserId(userId);
        cm.setRole(AppRole.staff);
        cm.setActive(true);
        cm.setPermissions(Map.of("settings", true));

        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin)).thenReturn(false);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of(cm));
        when(cafeMemberRepository.findByCafeIdAndUserIdAndIsActiveTrue(cafeA, userId)).thenReturn(Optional.of(cm));
        when(cafeRepository.findById(cafeA)).thenReturn(Optional.of(cafe));
        when(franchiseRepository.findById(franchiseA)).thenReturn(Optional.of(fran));

        mockMvc.perform(get("/api/v1/cafes/" + cafeA + "/activity-logs")
                        .header("Authorization", "Bearer staff-settings-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }
}
