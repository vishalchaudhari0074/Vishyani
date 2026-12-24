package com.cafora.backend.security;

import com.cafora.backend.config.CaforaProperties;
import java.nio.charset.StandardCharsets;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

/**
 * Builds a strict Supabase JWT decoder supporting either:
 *   1. HS256 shared secret (SUPABASE_JWT_SECRET) for legacy Supabase Auth projects.
 *   2. Asymmetric JWKS (RS256/ES256 via /.well-known/jwks.json) for Supabase asymmetric signing.
 * Never permits unsigned or unconfigured tokens.
 */
public final class SupabaseJwtDecoderFactory {

    private SupabaseJwtDecoderFactory() {}

    public static JwtDecoder create(CaforaProperties.SupabaseProps props) {
        String secret = props.jwtSecret() == null ? "" : props.jwtSecret().trim();
        String jwksUri = props.effectiveJwksUri();
        String issuer = props.effectiveIssuer();
        String audience = props.jwtAudience() == null ? "" : props.jwtAudience().trim();

        NimbusJwtDecoder decoder;
        if (!secret.isBlank()) {
            SecretKey key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            decoder = NimbusJwtDecoder.withSecretKey(key)
                    .macAlgorithm(MacAlgorithm.HS256)
                    .build();
        } else if (!jwksUri.isBlank()) {
            decoder = NimbusJwtDecoder.withJwkSetUri(jwksUri).build();
        } else {
            return token -> {
                throw new BadJwtException("Supabase JWT verification is not configured (set SUPABASE_JWT_SECRET or SUPABASE_URL).");
            };
        }

        OAuth2TokenValidator<Jwt> validator = buildValidator(issuer, audience);
        decoder.setJwtValidator(validator);
        return decoder;
    }

    public static OAuth2TokenValidator<Jwt> buildValidator(String issuer, String expectedAudience) {
        List<OAuth2TokenValidator<Jwt>> validators = new java.util.ArrayList<>();
        validators.add(new JwtTimestampValidator());
        if (issuer != null && !issuer.isBlank()) {
            validators.add(new JwtIssuerValidator(issuer));
        }
        if (expectedAudience != null && !expectedAudience.isBlank()) {
            validators.add(jwt -> {
                List<String> audiences = jwt.getAudience();
                if (audiences != null && audiences.contains(expectedAudience)) {
                    return OAuth2TokenValidatorResult.success();
                }
                return OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "JWT audience mismatch.", null)
                );
            });
        }
        return new DelegatingOAuth2TokenValidator<>(validators);
    }
}
