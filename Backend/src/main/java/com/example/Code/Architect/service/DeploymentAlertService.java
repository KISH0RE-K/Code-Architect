package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.security.CredentialEncryptionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

/** Sends deployment success/failure alerts by email and (optionally) Slack. Never throws. */
@Service
public class DeploymentAlertService {

    // Only Slack's webhook host is allowed, so a saved URL can't be used to reach internal hosts.
    public static final String SLACK_PREFIX = "https://hooks.slack.com/";

    private static final Logger log = LoggerFactory.getLogger(DeploymentAlertService.class);

    private final UserRepository userRepository;
    private final MailService mailService;
    private final CredentialEncryptionService encryption;
    private final RestClient http = RestClient.create();

    public DeploymentAlertService(
            UserRepository userRepository,
            MailService mailService,
            CredentialEncryptionService encryption) {
        this.userRepository = userRepository;
        this.mailService = mailService;
        this.encryption = encryption;
    }

    public void deploymentFinished(Long userId, String projectName, boolean success, String url, String detail) {
        User user = userRepository.findById(userId).orElse(null);
        if (user == null) return;

        String headline = success
                ? "✅ " + projectName + " is live"
                : "❌ " + projectName + " deployment failed";
        String body = success
                ? "Your Vercel deployment finished successfully." + (url == null ? "" : "\n" + url)
                : "Your Vercel deployment failed." + (detail == null ? "" : "\n" + detail);

        if (user.isDeployEmailAlerts()) {
            try {
                mailService.send(user.getEmail(), headline, body + "\n\n— Code Architect");
            } catch (RuntimeException ex) {
                log.warn("Deployment email alert failed: {}", ex.getMessage());
            }
        }

        if (user.getSlackWebhookUrl() != null) {
            try {
                String webhook = encryption.decrypt(user.getSlackWebhookUrl());
                if (webhook.startsWith(SLACK_PREFIX)) {
                    http.post().uri(webhook)
                            .contentType(MediaType.APPLICATION_JSON)
                            .body(Map.of("text", "*" + headline + "*\n" + body))
                            .retrieve()
                            .toBodilessEntity();
                }
            } catch (RuntimeException ex) {
                log.warn("Slack deployment alert failed: {}", ex.getMessage());
            }
        }
    }
}
