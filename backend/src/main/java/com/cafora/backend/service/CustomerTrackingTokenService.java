package com.cafora.backend.service;

import com.cafora.backend.config.CaforaProperties;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;

/**
 * Issues and verifies short-lived HMAC-SHA256 customer tracking tokens bound to
 * (cafeId, normalizedPhone) to eliminate anonymous phone-number IDOR on public QR routes.
 */
@Service
public class CustomerTrackingTokenService {

    private static final String HMAC_ALG = "HmacSHA256";
    private static final long TTL_SECONDS = 24L * 60L * 60L;

    private final byte[] secretBytes;

    public CustomerTrackingTokenService(CaforaProperties properties) {
        String configured = properties.supabase().jwtSecret();
        if (configured != null && !configured.isBlank()) {
            this.secretBytes = configured.trim().getBytes(StandardCharsets.UTF_8);
        } else {
            byte[] ephemeral = new byte[32];
            new SecureRandom().nextBytes(ephemeral);
            this.secretBytes = ephemeral;
        }
    }

    public String issue(UUID cafeId, String normalizedPhone) {
        long exp = Instant.now().getEpochSecond() + TTL_SECONDS;
        String payload = cafeId + ":" + normalizedPhone + ":" + exp;
        String encodedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String sig = sign(encodedPayload);
        return encodedPayload + "." + sig;
    }

    public Optional<String> verifyAndExtractPhone(String token, UUID expectedCafeId) {
        if (token == null || token.isBlank()) return Optional.empty();
        int dot = token.indexOf('.');
        if (dot <= 0 || dot >= token.length() - 1) return Optional.empty();

        String encodedPayload = token.substring(0, dot);
        String providedSig = token.substring(dot + 1);
        String expectedSig = sign(encodedPayload);

        if (!MessageDigest.isEqual(
                providedSig.getBytes(StandardCharsets.UTF_8),
                expectedSig.getBytes(StandardCharsets.UTF_8)
        )) {
            return Optional.empty();
        }

        try {
            String decoded = new String(Base64.getUrlDecoder().decode(encodedPayload), StandardCharsets.UTF_8);
            String[] parts = decoded.split(":");
            if (parts.length != 3) return Optional.empty();
            UUID cafeId = UUID.fromString(parts[0]);
            String phone = parts[1];
            long exp = Long.parseLong(parts[2]);
            if (!expectedCafeId.equals(cafeId)) return Optional.empty();
            if (Instant.now().getEpochSecond() > exp) return Optional.empty();
            return Optional.of(phone);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(new SecretKeySpec(secretBytes, HMAC_ALG));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to sign tracking token", ex);
        }
    }
}
