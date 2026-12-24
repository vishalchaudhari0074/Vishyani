package com.cafora.backend.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cafora.backend.config.CaforaProperties;
import com.cafora.backend.config.CorsConfig;
import com.cafora.backend.config.SecurityConfig;
import com.cafora.backend.dto.AuthContextResponse;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.repository.UserRoleRepository;
import com.cafora.backend.security.SupabaseJwtAuthenticationConverter;
import com.cafora.backend.service.AuthContextService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = AuthController.class)
@Import({SecurityConfig.class, CorsConfig.class, SupabaseJwtAuthenticationConverter.class})
@EnableConfigurationProperties(CaforaProperties.class)
class AuthControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private AuthContextService authContextService;

    @MockitoBean
    private ProfileRepository profileRepository;

    @MockitoBean
    private UserRoleRepository userRoleRepository;

    @MockitoBean
    private FranchiseMemberRepository franchiseMemberRepository;

    @MockitoBean
    private CafeMemberRepository cafeMemberRepository;

    @Test
    void rejectsUnauthenticatedRequestWith401JsonEnvelope() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void rejectsInvalidJwtWith401() throws Exception {
        when(jwtDecoder.decode("bad-token")).thenThrow(new BadJwtException("Invalid signature"));

        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer bad-token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void returnsAuthContextForValidActiveMasterAdminJwt() throws Exception {
        UUID userId = UUID.randomUUID();
        Jwt jwt = Jwt.withTokenValue("good-token")
                .header("alg", "HS256")
                .subject(userId.toString())
                .audience(List.of("authenticated"))
                .issuedAt(Instant.now().minusSeconds(10))
                .expiresAt(Instant.now().plusSeconds(300))
                .build();

        ProfileEntity profile = org.mockito.Mockito.mock(ProfileEntity.class);
        when(profile.isActive()).thenReturn(true);
        when(profile.getEmail()).thenReturn("master@cafora.test");

        when(jwtDecoder.decode("good-token")).thenReturn(jwt);
        when(profileRepository.findById(userId)).thenReturn(Optional.of(profile));
        when(userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin)).thenReturn(true);
        when(franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());
        when(cafeMemberRepository.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of());

        when(authContextService.buildAuthContext(userId)).thenReturn(new AuthContextResponse(
                true,
                null,
                null,
                new AuthContextResponse.UserProfileDto(userId, "master@cafora.test", "Master Admin", null),
                "master_admin",
                true,
                List.of(),
                List.of()
        ));

        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer good-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.primary_role").value("master_admin"))
                .andExpect(jsonPath("$.is_master_admin").value(true))
                .andExpect(jsonPath("$.user.email").value("master@cafora.test"));
    }
}
