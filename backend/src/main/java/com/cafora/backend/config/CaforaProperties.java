package com.cafora.backend.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "cafora")
public record CaforaProperties(
        SupabaseProps supabase,
        CorsProps cors
) {
    public CaforaProperties {
        if (supabase == null) {
            supabase = new SupabaseProps("", "", "", "authenticated", "", "");
        }
        if (cors == null) {
            cors = new CorsProps(List.of("http://localhost:5173"));
        }
    }

    public record SupabaseProps(
            String url,
            String jwtIssuer,
            String jwksUri,
            String jwtAudience,
            String jwtSecret,
            String serviceRoleKey
    ) {
        public String normalizedUrl() {
            if (url == null) return "";
            return url.trim().replaceAll("/rest/v1/?$", "").replaceAll("/+$", "");
        }

        public String effectiveIssuer() {
            if (jwtIssuer != null && !jwtIssuer.isBlank()) {
                return jwtIssuer.trim().replaceAll("/+$", "");
            }
            String base = normalizedUrl();
            return base.isBlank() ? "" : base + "/auth/v1";
        }

        public String effectiveJwksUri() {
            if (jwksUri != null && !jwksUri.isBlank()) {
                return jwksUri.trim();
            }
            String issuer = effectiveIssuer();
            return issuer.isBlank() ? "" : issuer + "/.well-known/jwks.json";
        }
    }

    public record CorsProps(List<String> allowedOrigins) {
        public CorsProps {
            if (allowedOrigins == null || allowedOrigins.isEmpty()) {
                allowedOrigins = List.of("http://localhost:5173");
            }
        }
    }
}
