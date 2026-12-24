package com.cafora.backend.security;

import com.cafora.backend.constants.AppRoles;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeMemberEntity;
import com.cafora.backend.entity.FranchiseMemberEntity;
import com.cafora.backend.entity.ProfileEntity;
import com.cafora.backend.repository.CafeMemberRepository;
import com.cafora.backend.repository.FranchiseMemberRepository;
import com.cafora.backend.repository.ProfileRepository;
import com.cafora.backend.repository.UserRoleRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Resolves authoritative Cafora role and tenant memberships from PostgreSQL
 * for every verified Supabase JWT. Never trusts role or tenant claims sent by clients.
 */
@Component
public class SupabaseJwtAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final ProfileRepository profileRepository;
    private final UserRoleRepository userRoleRepository;
    private final FranchiseMemberRepository franchiseMemberRepository;
    private final CafeMemberRepository cafeMemberRepository;

    public SupabaseJwtAuthenticationConverter(
            ProfileRepository profileRepository,
            UserRoleRepository userRoleRepository,
            FranchiseMemberRepository franchiseMemberRepository,
            CafeMemberRepository cafeMemberRepository
    ) {
        this.profileRepository = profileRepository;
        this.userRoleRepository = userRoleRepository;
        this.franchiseMemberRepository = franchiseMemberRepository;
        this.cafeMemberRepository = cafeMemberRepository;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        String sub = jwt.getSubject();
        if (sub == null || sub.isBlank()) {
            throw new JwtException("JWT is missing subject claim.");
        }

        final UUID userId;
        try {
            userId = UUID.fromString(sub);
        } catch (IllegalArgumentException ex) {
            throw new JwtException("JWT subject is not a valid UUID.");
        }

        ProfileEntity profile = profileRepository.findById(userId)
                .orElseThrow(() -> new DisabledException("Profile not provisioned."));

        if (!profile.isActive()) {
            throw new DisabledException(
                    profile.getSuspendedReason() != null && !profile.getSuspendedReason().isBlank()
                            ? profile.getSuspendedReason()
                            : "Your account has been suspended."
            );
        }

        Set<GrantedAuthority> authorities = new HashSet<>();
        boolean isMaster = userRoleRepository.existsByUserIdAndRoleAndIsActiveTrue(userId, AppRole.master_admin);
        if (isMaster) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + AppRoles.MASTER_ADMIN.toUpperCase()));
        }

        List<FranchiseMemberEntity> franchiseMemberships = franchiseMemberRepository.findByUserIdAndIsActiveTrue(userId);
        Set<UUID> franchiseIds = franchiseMemberships.stream()
                .map(FranchiseMemberEntity::getFranchiseId)
                .collect(Collectors.toUnmodifiableSet());
        if (!franchiseIds.isEmpty()) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + AppRoles.FRANCHISE_ADMIN.toUpperCase()));
        }

        List<CafeMemberEntity> cafeMemberships = cafeMemberRepository.findByUserIdAndIsActiveTrue(userId);
        Set<UUID> cafeIds = cafeMemberships.stream()
                .map(CafeMemberEntity::getCafeId)
                .collect(Collectors.toUnmodifiableSet());
        for (CafeMemberEntity cm : cafeMemberships) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + cm.getRole().name().toUpperCase()));
        }

        TenantPrincipal principal = new TenantPrincipal(userId, profile.getEmail(), isMaster, franchiseIds, cafeIds);
        JwtAuthenticationToken token = new JwtAuthenticationToken(jwt, authorities, userId.toString());
        token.setDetails(principal);
        return token;
    }
}
