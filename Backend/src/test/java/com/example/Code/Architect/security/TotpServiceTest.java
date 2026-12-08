package com.example.Code.Architect.security;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class TotpServiceTest {

    @Test
    void matchesRfc6238Vector() {
        // RFC 6238 SHA-1 secret "12345678901234567890", T=59s -> 94287082 (last 6 digits: 287082).
        byte[] key = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);
        assertEquals("287082", TotpService.code(key, 59 / 30));
    }

    @Test
    void base32RoundTripsAndCurrentCodeVerifies() {
        TotpService totp = new TotpService();
        String secret = totp.newSecret();
        byte[] key = TotpService.decodeBase32(secret);
        assertEquals(secret, TotpService.base32(key));

        String now = TotpService.code(key, System.currentTimeMillis() / 1000 / 30);
        assertTrue(totp.verify(secret, now));
        assertFalse(totp.verify(secret, "abcdef"));
    }
}
