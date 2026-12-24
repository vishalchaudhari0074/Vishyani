package com.cafora.backend.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.cafora.backend.config.CaforaProperties;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

class SupabaseJwtDecoderFactoryTest {

    private static final String TEST_SECRET = "cafora-test-hs256-signing-secret-must-be-at-least-32-bytes!";
    private static final String ISSUER = "https://example.supabase.co/auth/v1";

    private String signToken(String secret, String issuer, String audience, Instant expiresAt, String subject) throws Exception {
        JWSSigner signer = new MACSigner(secret.getBytes(StandardCharsets.UTF_8));
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(subject)
                .issuer(issuer)
                .audience(audience)
                .issueTime(Date.from(Instant.now().minusSeconds(60)))
                .expirationTime(Date.from(expiresAt))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(signer);
        return jwt.serialize();
    }

    private JwtDecoder createDecoder() {
        return SupabaseJwtDecoderFactory.create(
                new CaforaProperties.SupabaseProps("https://example.supabase.co", ISSUER, "", "authenticated", TEST_SECRET, "")
        );
    }

    @Test
    void acceptsValidSignedSupabaseJwt() throws Exception {
        String sub = UUID.randomUUID().toString();
        String token = signToken(TEST_SECRET, ISSUER, "authenticated", Instant.now().plusSeconds(300), sub);
        Jwt decoded = createDecoder().decode(token);
        assertEquals(sub, decoded.getSubject());
        assertEquals(List.of("authenticated"), decoded.getAudience());
    }

    @Test
    void rejectsExpiredJwt() throws Exception {
        String token = signToken(TEST_SECRET, ISSUER, "authenticated", Instant.now().minusSeconds(600), UUID.randomUUID().toString());
        assertThrows(JwtException.class, () -> createDecoder().decode(token));
    }

    @Test
    void rejectsWrongIssuerOrAudience() throws Exception {
        String wrongIss = signToken(TEST_SECRET, "https://attacker.example/auth/v1", "authenticated", Instant.now().plusSeconds(300), UUID.randomUUID().toString());
        assertThrows(JwtException.class, () -> createDecoder().decode(wrongIss));

        String wrongAud = signToken(TEST_SECRET, ISSUER, "anon", Instant.now().plusSeconds(300), UUID.randomUUID().toString());
        assertThrows(JwtException.class, () -> createDecoder().decode(wrongAud));
    }

    @Test
    void rejectsTamperedSignature() throws Exception {
        String otherSecret = "completely-different-secret-key-at-least-32-bytes-long!";
        String token = signToken(otherSecret, ISSUER, "authenticated", Instant.now().plusSeconds(300), UUID.randomUUID().toString());
        assertThrows(JwtException.class, () -> createDecoder().decode(token));
    }

    @Test
    void rejectsTokensWhenUnconfigured() {
        JwtDecoder decoder = SupabaseJwtDecoderFactory.create(
                new CaforaProperties.SupabaseProps("", "", "", "authenticated", "", "")
        );
        assertThrows(JwtException.class, () -> decoder.decode("anything"));
    }
}
