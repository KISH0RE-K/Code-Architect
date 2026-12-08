package com.example.Code.Architect.service;

import com.example.Code.Architect.security.JwtService;
import tools.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Map;

/**
 * GitHub / Google sign-in (OAuth 2.0 authorization-code flow, server side).
 * The state parameter is a signed token bound to a nonce cookie, which blocks login CSRF.
 * The resulting JWT is handed to the SPA in the URL fragment (never sent to servers or logs).
 */
@Service
public class OAuthService {

    public static final String NONCE_COOKIE = "ca_oauth_nonce";
    private static final Logger log = LoggerFactory.getLogger(OAuthService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JwtService jwtService;
    private final UserService userService;
    private final RestClient http = RestClient.create();

    private final String githubId;
    private final String githubSecret;
    private final String googleId;
    private final String googleSecret;
    private final String backendUrl;
    private final String frontendUrl;

    public OAuthService(
            JwtService jwtService,
            UserService userService,
            @Value("${codearchitect.oauth.github.client-id:}") String githubId,
            @Value("${codearchitect.oauth.github.client-secret:}") String githubSecret,
            @Value("${codearchitect.oauth.google.client-id:}") String googleId,
            @Value("${codearchitect.oauth.google.client-secret:}") String googleSecret,
            @Value("${codearchitect.backend-url:http://localhost:1234}") String backendUrl,
            @Value("${codearchitect.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.jwtService = jwtService;
        this.userService = userService;
        this.githubId = githubId;
        this.githubSecret = githubSecret;
        this.googleId = googleId;
        this.googleSecret = googleSecret;
        this.backendUrl = backendUrl.replaceAll("/+$", "");
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    public Map<String, Boolean> providers() {
        return Map.of("github", configured("github"), "google", configured("google"));
    }

    public String newNonce() {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    public String authorizeUrl(String provider, String nonce) {
        requireConfigured(provider);
        String state = jwtService.generatePurposeToken(provider + ":" + nonce, "oauth-state", 10 * 60_000L);
        String redirect = enc(redirectUri(provider));
        if ("github".equals(provider)) {
            return "https://github.com/login/oauth/authorize?client_id=" + enc(githubId)
                    + "&redirect_uri=" + redirect + "&scope=" + enc("read:user user:email")
                    + "&state=" + enc(state) + "&allow_signup=true";
        }
        return "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + enc(googleId)
                + "&redirect_uri=" + redirect + "&response_type=code&scope=" + enc("openid email profile")
                + "&state=" + enc(state) + "&prompt=select_account";
    }

    /** Handles the provider callback and returns where to send the browser. */
    public String callback(String provider, String code, String state, String nonceCookie, String error) {
        try {
            if (error != null) return fail("Sign-in was cancelled.");
            requireConfigured(provider);
            String subject = state == null ? null : jwtService.verifyPurposeToken(state, "oauth-state");
            if (subject == null || nonceCookie == null || !subject.equals(provider + ":" + nonceCookie)) {
                return fail("Your sign-in link expired. Please try again.");
            }
            if (code == null || code.isBlank()) return fail("The provider did not return an authorization code.");

            Object result = "github".equals(provider) ? github(code) : google(code);

            if (result instanceof String token) {
                return frontendUrl + "/oauth/callback#token=" + enc(token);
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> challenge = (Map<String, Object>) result;
            return frontendUrl + "/oauth/callback#challenge=" + enc(String.valueOf(challenge.get("challengeToken")));
        } catch (OAuthFailure ex) {
            return fail(ex.getMessage());
        } catch (RuntimeException ex) {
            log.warn("OAuth {} sign-in failed: {}", provider, ex.getMessage());
            return fail("Sign-in failed. Please try again.");
        }
    }

    private Object github(String code) {
        JsonNode token = http.post().uri("https://github.com/login/oauth/access_token")
                .accept(MediaType.APPLICATION_JSON)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("client_id", githubId, "client_secret", githubSecret,
                        "code", code, "redirect_uri", redirectUri("github")))
                .retrieve().body(JsonNode.class);
        String accessToken = token == null ? "" : token.path("access_token").asText("");
        if (accessToken.isBlank()) throw new OAuthFailure("GitHub sign-in failed.");

        RestClient api = RestClient.builder().baseUrl("https://api.github.com")
                .defaultHeader("Authorization", "Bearer " + accessToken)
                .defaultHeader("Accept", "application/vnd.github+json").build();
        JsonNode user = api.get().uri("/user").retrieve().body(JsonNode.class);
        JsonNode emails = api.get().uri("/user/emails").retrieve().body(JsonNode.class);

        String email = null;
        if (emails != null) {
            for (JsonNode item : emails) {
                if (item.path("primary").asBoolean() && item.path("verified").asBoolean()) {
                    email = item.path("email").asText();
                }
            }
        }
        if (email == null) throw new OAuthFailure("Your GitHub account has no verified primary email.");

        String name = user.path("name").asText("");
        return userService.oauthLogin("github", user.path("id").asText(), email,
                name.isBlank() ? user.path("login").asText() : name);
    }

    private Object google(String code) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("code", code);
        form.add("client_id", googleId);
        form.add("client_secret", googleSecret);
        form.add("redirect_uri", redirectUri("google"));
        form.add("grant_type", "authorization_code");

        JsonNode token = http.post().uri("https://oauth2.googleapis.com/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form).retrieve().body(JsonNode.class);
        String accessToken = token == null ? "" : token.path("access_token").asText("");
        if (accessToken.isBlank()) throw new OAuthFailure("Google sign-in failed.");

        JsonNode info = http.get().uri("https://openidconnect.googleapis.com/v1/userinfo")
                .header("Authorization", "Bearer " + accessToken)
                .retrieve().body(JsonNode.class);
        if (info == null || !info.path("email_verified").asBoolean(false)) {
            throw new OAuthFailure("Your Google email address is not verified.");
        }
        return userService.oauthLogin("google", info.path("sub").asText(),
                info.path("email").asText(), info.path("name").asText(""));
    }

    private boolean configured(String provider) {
        return "github".equals(provider)
                ? !githubId.isBlank() && !githubSecret.isBlank()
                : "google".equals(provider) && !googleId.isBlank() && !googleSecret.isBlank();
    }

    private void requireConfigured(String provider) {
        if (!configured(provider)) throw new OAuthFailure("This sign-in method is not configured.");
    }

    private String redirectUri(String provider) {
        return backendUrl + "/api/auth/oauth/" + provider + "/callback";
    }

    private String fail(String message) {
        return frontendUrl + "/oauth/callback#error=" + enc(message);
    }

    private static String enc(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static class OAuthFailure extends RuntimeException {
        OAuthFailure(String message) { super(message); }
    }
}
