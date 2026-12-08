package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.ChangePasswordRequest;
import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.UserService;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/me")
public class ProfileController {

    // Gemini 2.5 models accept up to 65,536 output tokens.
    static final int MIN_AI_TOKENS = 2048;
    static final int MAX_AI_TOKENS = 65536;

    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final UserService userService;
    private final com.example.Code.Architect.service.AiUsageService usageService;
    private final com.example.Code.Architect.service.UserCredentialsService credentialsService;
    private final com.example.Code.Architect.security.CredentialEncryptionService encryption;

    public ProfileController(
            UserRepository userRepository,
            CurrentUserProvider currentUserProvider,
            UserService userService,
            com.example.Code.Architect.service.AiUsageService usageService,
            com.example.Code.Architect.service.UserCredentialsService credentialsService,
            com.example.Code.Architect.security.CredentialEncryptionService encryption) {
        this.userRepository = userRepository;
        this.currentUserProvider = currentUserProvider;
        this.userService = userService;
        this.usageService = usageService;
        this.credentialsService = credentialsService;
        this.encryption = encryption;
    }

    @GetMapping("/ai-usage")
    public ResponseEntity<Map<String, Object>> aiUsage() {
        boolean ownKey = Boolean.TRUE.equals(credentialsService.getConnectionStatus().get("gemini"));
        return ResponseEntity.ok(usageService.summary(!ownKey));
    }

    @GetMapping("/profile")
    public ResponseEntity<Map<String, Object>> getProfile() {
        return ResponseEntity.ok(toProfile(getCurrentUser(), null));
    }

    @PutMapping("/profile")
    public ResponseEntity<Map<String, Object>> updateProfile(
            @RequestBody ProfileRequest request) {

        User user = getCurrentUser();

        // Partial update: only fields that are present change.
        if (request.name() != null) {
            if (request.name().isBlank()) {
                return ResponseEntity.badRequest().body(Map.<String, Object>of("message", "Full name is required"));
            }
            if (request.name().trim().length() > 100) {
                return ResponseEntity.badRequest().body(Map.<String, Object>of("message", "Full name must be 100 characters or fewer"));
            }
            user.setName(request.name().trim());
        }

        if (request.aiMaxOutputTokens() != null) {
            int value = request.aiMaxOutputTokens();
            if (value == 0) {
                user.setAiMaxOutputTokens(null); // back to server default
            } else if (value < MIN_AI_TOKENS || value > MAX_AI_TOKENS) {
                return ResponseEntity.badRequest().body(Map.<String, Object>of("message",
                        "AI output token limit must be between " + MIN_AI_TOKENS + " and " + MAX_AI_TOKENS));
            } else {
                user.setAiMaxOutputTokens(value);
            }
        }

        if (request.deployEmailAlerts() != null) {
            user.setDeployEmailAlerts(request.deployEmailAlerts());
        }

        if (request.slackWebhookUrl() != null) {
            String url = request.slackWebhookUrl().trim();
            if (url.isEmpty()) {
                user.setSlackWebhookUrl(null);
            } else if (!url.startsWith(com.example.Code.Architect.service.DeploymentAlertService.SLACK_PREFIX)
                    || url.length() > 500) {
                return ResponseEntity.badRequest().body(Map.<String, Object>of("message",
                        "Enter a Slack incoming webhook URL (https://hooks.slack.com/...)"));
            } else {
                user.setSlackWebhookUrl(encryption.encrypt(url));
            }
        }

        userRepository.save(user);

        return ResponseEntity.ok(toProfile(user, "Profile updated successfully"));
    }

    @PutMapping("/password")
    public ResponseEntity<Map<String, String>> changePassword(
            @Valid @RequestBody ChangePasswordRequest request) {

        String token = userService.changePassword(
                currentUserProvider.getCurrentUserId(),
                request.currentPassword(),
                request.newPassword());

        return ResponseEntity.ok(Map.of(
                "message", "Password changed. Other sessions have been signed out.",
                "token", token));
    }

    // ----- Two-factor authentication -----

    @PostMapping("/2fa/setup")
    public ResponseEntity<Map<String, String>> setupTwoFactor() {
        return ResponseEntity.ok(userService.setupTwoFactor(currentUserProvider.getCurrentUserId()));
    }

    @PostMapping("/2fa/enable")
    public ResponseEntity<Map<String, Object>> enableTwoFactor(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(Map.of(
                "message", "Two-factor authentication enabled.",
                "recoveryCodes", userService.enableTwoFactor(currentUserProvider.getCurrentUserId(), body.get("code"))));
    }

    @PostMapping("/2fa/disable")
    public ResponseEntity<Map<String, String>> disableTwoFactor(@RequestBody Map<String, String> body) {
        userService.disableTwoFactor(currentUserProvider.getCurrentUserId(), body.get("password"), body.get("code"));
        return ResponseEntity.ok(Map.of("message", "Two-factor authentication disabled."));
    }

    private Map<String, Object> toProfile(User user, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", user.getName() == null ? "" : user.getName());
        body.put("email", user.getEmail());
        body.put("emailVerified", user.isEmailVerified());
        body.put("aiMaxOutputTokens", user.getAiMaxOutputTokens());
        body.put("deployEmailAlerts", user.isDeployEmailAlerts());
        body.put("slackConfigured", user.getSlackWebhookUrl() != null);
        body.put("twoFactorEnabled", user.isTotpEnabled());
        body.put("githubLinked", user.getGithubOauthId() != null);
        body.put("googleLinked", user.getGoogleOauthId() != null);
        if (message != null) body.put("message", message);
        return body;
    }

    private User getCurrentUser() {
        Long userId = currentUserProvider.getCurrentUserId();

        return userRepository.findById(userId)
                .orElseThrow(() ->
                        new IllegalStateException("User not found"));
    }

    public record ProfileRequest(
            String name,
            Integer aiMaxOutputTokens,
            Boolean deployEmailAlerts,
            String slackWebhookUrl) {}
}
