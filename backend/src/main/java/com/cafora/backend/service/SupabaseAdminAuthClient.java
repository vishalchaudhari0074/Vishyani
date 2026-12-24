package com.cafora.backend.service;

import com.cafora.backend.config.CaforaProperties;
import com.cafora.backend.exception.ApiException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Server-side wrapper around Supabase Auth Admin API.
 * Uses SUPABASE_SERVICE_ROLE_KEY strictly on the Java backend; never exposed to React.
 */
@Component
public class SupabaseAdminAuthClient {

    private final CaforaProperties.SupabaseProps props;

    public SupabaseAdminAuthClient(CaforaProperties properties) {
        this.props = properties.supabase();
    }

    private RestClient client() {
        String baseUrl = props.normalizedUrl();
        String key = props.serviceRoleKey() == null ? "" : props.serviceRoleKey().trim();
        if (baseUrl.isBlank() || key.isBlank()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AUTH_ADMIN_NOT_CONFIGURED",
                    "Supabase Admin Auth is not configured on the backend."
            );
        }
        return RestClient.builder()
                .baseUrl(baseUrl + "/auth/v1")
                .defaultHeader("apikey", key)
                .defaultHeader("Authorization", "Bearer " + key)
                .build();
    }

    @SuppressWarnings("unchecked")
    public Optional<UUID> findUserIdByEmail(String email) {
        RestClient rc = client();
        String target = email.trim().toLowerCase();
        try {
            for (int page = 1; page <= 20; page++) {
                int currentPage = page;
                Map<String, Object> body = rc.get()
                        .uri(u -> u.path("/admin/users").queryParam("page", currentPage).queryParam("per_page", 1000).build())
                        .retrieve()
                        .body(new ParameterizedTypeReference<>() {});
                if (body == null) return Optional.empty();
                List<Map<String, Object>> users = (List<Map<String, Object>>) body.get("users");
                if (users == null || users.isEmpty()) return Optional.empty();
                for (Map<String, Object> u : users) {
                    Object uEmail = u.get("email");
                    if (uEmail != null && target.equalsIgnoreCase(String.valueOf(uEmail))) {
                        return Optional.of(UUID.fromString(String.valueOf(u.get("id"))));
                    }
                }
                if (users.size() < 1000) return Optional.empty();
            }
            return Optional.empty();
        } catch (RestClientException ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "AUTH_ADMIN_ERROR", "Could not query Supabase Auth users.");
        }
    }

    public UUID createUser(String email, String password, String fullName) {
        RestClient rc = client();
        try {
            Map<String, Object> created = rc.post()
                    .uri("/admin/users")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "email", email.trim().toLowerCase(),
                            "password", password,
                            "email_confirm", true,
                            "user_metadata", Map.of("full_name", fullName == null ? "" : fullName.trim())
                    ))
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (created == null || created.get("id") == null) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "AUTH_ADMIN_ERROR", "Supabase Auth returned no user ID.");
            }
            return UUID.fromString(String.valueOf(created.get("id")));
        } catch (RestClientException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "AUTH_USER_CREATE_FAILED", "Could not create Auth user.");
        }
    }

    public void updatePassword(UUID userId, String newPassword) {
        RestClient rc = client();
        try {
            rc.put()
                    .uri("/admin/users/{id}", userId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("password", newPassword))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORD_RESET_FAILED", "Could not update user password.");
        }
    }

    public void sendPasswordResetEmail(String email, String redirectTo) {
        RestClient rc = client();
        try {
            Map<String, Object> payload = redirectTo != null && !redirectTo.isBlank()
                    ? Map.of("email", email.trim().toLowerCase(), "redirect_to", redirectTo)
                    : Map.of("email", email.trim().toLowerCase());
            rc.post()
                    .uri("/recover")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "RECOVERY_EMAIL_FAILED", "Could not send password recovery email.");
        }
    }
}
