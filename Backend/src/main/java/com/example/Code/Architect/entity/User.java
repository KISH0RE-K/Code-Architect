
package com.example.Code.Architect.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @Column(unique = true, nullable = false)
    private String email;

    @Column(nullable = false)
    private String password;

    // null = account created before verification existed; treated as verified.
    private Boolean emailVerified;

    // JWTs issued before this instant are rejected (password change / reset).
    private java.time.Instant passwordChangedAt;

    // Per-user override for the AI output token budget (null = server default).
    private Integer aiMaxOutputTokens;

    // Encrypted Slack incoming-webhook URL for deployment alerts (null = none).
    @Column(length = 1024)
    private String slackWebhookUrl;

    // Email on deployment success/failure; null = enabled (default).
    private Boolean deployEmailAlerts;

    // TOTP two-factor authentication: encrypted base32 secret; enabled only after confirmation.
    @Column(length = 512)
    private String totpSecret;

    private Boolean totpEnabled;

    // Comma-separated SHA-256 hashes of unused one-time recovery codes.
    @Column(length = 1024)
    private String totpRecoveryCodes;

    public String getTotpRecoveryCodes() { return totpRecoveryCodes; }
    public void setTotpRecoveryCodes(String totpRecoveryCodes) { this.totpRecoveryCodes = totpRecoveryCodes; }

    // OAuth identities linked to this account.
    private String githubOauthId;

    private String googleOauthId;

    public String getSlackWebhookUrl() { return slackWebhookUrl; }
    public void setSlackWebhookUrl(String slackWebhookUrl) { this.slackWebhookUrl = slackWebhookUrl; }
    public boolean isDeployEmailAlerts() { return !Boolean.FALSE.equals(deployEmailAlerts); }
    public void setDeployEmailAlerts(Boolean deployEmailAlerts) { this.deployEmailAlerts = deployEmailAlerts; }
    public String getTotpSecret() { return totpSecret; }
    public void setTotpSecret(String totpSecret) { this.totpSecret = totpSecret; }
    public boolean isTotpEnabled() { return Boolean.TRUE.equals(totpEnabled); }
    public void setTotpEnabled(Boolean totpEnabled) { this.totpEnabled = totpEnabled; }
    public String getGithubOauthId() { return githubOauthId; }
    public void setGithubOauthId(String githubOauthId) { this.githubOauthId = githubOauthId; }
    public String getGoogleOauthId() { return googleOauthId; }
    public void setGoogleOauthId(String googleOauthId) { this.googleOauthId = googleOauthId; }

    public boolean isEmailVerified() {
        return !Boolean.FALSE.equals(emailVerified);
    }

    public void setEmailVerified(Boolean emailVerified) {
        this.emailVerified = emailVerified;
    }

    public java.time.Instant getPasswordChangedAt() {
        return passwordChangedAt;
    }

    public void setPasswordChangedAt(java.time.Instant passwordChangedAt) {
        this.passwordChangedAt = passwordChangedAt;
    }

    public Integer getAiMaxOutputTokens() {
        return aiMaxOutputTokens;
    }

    public void setAiMaxOutputTokens(Integer aiMaxOutputTokens) {
        this.aiMaxOutputTokens = aiMaxOutputTokens;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}
