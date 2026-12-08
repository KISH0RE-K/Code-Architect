
package com.example.Code.Architect.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey signingKey;

    public JwtService(@Value("${codearchitect.jwt.secret}") String secret) {
        if (secret == null ||
                secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalArgumentException(
                    "JWT secret must contain at least 32 bytes");
        }

        this.signingKey = Keys.hmacShaKeyFor(
                secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(String email) {
        long now = System.currentTimeMillis();

        return Jwts.builder()
                .subject(email)
                .issuedAt(new Date(now))
                .expiration(new Date(now + 86_400_000L))
                .signWith(signingKey)
                .compact();
    }

    public String extractEmail(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload()
                .getSubject();
    }

    /**
     * Short-lived, single-purpose token (e.g. "2fa" login challenge, "oauth-state").
     * Purpose tokens carry a "typ" claim and are never accepted as access tokens.
     */
    public String generatePurposeToken(String subject, String purpose, long ttlMillis) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .subject(subject)
                .claim("typ", purpose)
                .issuedAt(new Date(now))
                .expiration(new Date(now + ttlMillis))
                .signWith(signingKey)
                .compact();
    }

    /** Returns the subject if the token is valid and has the given purpose, else null. */
    public String verifyPurposeToken(String token, String purpose) {
        try {
            var claims = Jwts.parser().verifyWith(signingKey).build()
                    .parseSignedClaims(token).getPayload();
            return purpose.equals(claims.get("typ", String.class)) ? claims.getSubject() : null;
        } catch (Exception ex) {
            return null;
        }
    }

    /** Access tokens have no "typ" claim. */
    public boolean isAccessToken(String token) {
        try {
            return Jwts.parser().verifyWith(signingKey).build()
                    .parseSignedClaims(token).getPayload().get("typ") == null;
        } catch (Exception ex) {
            return false;
        }
    }

    public Date extractIssuedAt(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload()
                .getIssuedAt();
    }

    public boolean isTokenValid(String token, String email) {
        try {
            return email.equals(extractEmail(token));
        } catch (Exception exception) {
            return false;
        }
    }
}
