package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.entity.UserCredentials;
import com.example.Code.Architect.repository.UserCredentialsRepository;
import com.example.Code.Architect.repository.AiUsageRepository;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.security.CredentialEncryptionService;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class UserCredentialsService {

    private final UserCredentialsRepository credentialsRepository;
    private final AiUsageRepository aiUsageRepository;
    private final UserRepository userRepository;
    private final CredentialEncryptionService encryptionService;
    private final CurrentUserProvider currentUserProvider;
    private final TransactionTemplate transactionTemplate;
    private final RestClient renderClient;
    private final AiUsageService aiUsageService;

    public UserCredentialsService(
            UserCredentialsRepository credentialsRepository,
            AiUsageRepository aiUsageRepository,
            UserRepository userRepository,
            AiUsageService aiUsageService,
            CredentialEncryptionService encryptionService,
            CurrentUserProvider currentUserProvider,
            PlatformTransactionManager transactionManager) {

        this.credentialsRepository = credentialsRepository;
        this.aiUsageRepository = aiUsageRepository;
        this.userRepository = userRepository;
        this.aiUsageService = aiUsageService;
        this.encryptionService = encryptionService;
        this.currentUserProvider = currentUserProvider;
        this.transactionTemplate = new TransactionTemplate(transactionManager);

        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        JdkClientHttpRequestFactory requestFactory =
                new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(10));

        this.renderClient = RestClient.builder()
                .baseUrl("https://api.render.com/v1")
                .defaultHeader("Accept", "application/json")
                .requestFactory(requestFactory)
                .build();
    }

    public Map<String, Boolean> saveCredentials(
            String geminiKey,
            String githubToken,
            String vercelToken) {
        return saveCredentials(geminiKey, githubToken, vercelToken, null);
    }

    public Map<String, Boolean> saveCredentials(
            String geminiKey,
            String githubToken,
            String vercelToken,
            String renderApiKey) {

        Long userId = currentUserProvider.getCurrentUserId();

        // Validate against Render BEFORE opening a database transaction.
        String validatedOwnerId = hasValue(renderApiKey)
                ? validateRenderKeyAndFetchOwnerId(renderApiKey.trim())
                : null;

        return transactionTemplate.execute(status -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() ->
                            new IllegalStateException("User not found"));

            UserCredentials credentials =
                    credentialsRepository.findByUserId(userId)
                            .orElseGet(() -> {
                                UserCredentials newCredentials =
                                        new UserCredentials();
                                newCredentials.setUser(user);
                                return newCredentials;
                            });

            if (hasValue(geminiKey)) {
                String newGeminiKey = geminiKey.trim();
                if (hasGeminiKeyChanged(credentials, newGeminiKey)) {

    // Clear saved usage statistics.
    aiUsageRepository.deleteAllByUserId(userId);

    // Clear the in-memory per-minute request counter.
    aiUsageService.resetRateLimitWindow(userId);
}
                credentials.setGeminiApiKey(
                        encryptionService.encrypt(newGeminiKey));
            }

            if (hasValue(githubToken)) {
                credentials.setGithubToken(
                        encryptionService.encrypt(githubToken.trim()));
            }

            if (hasValue(vercelToken)) {
                credentials.setVercelToken(
                        encryptionService.encrypt(vercelToken.trim()));
            }

            if (hasValue(renderApiKey)) {
                credentials.setRenderApiKey(
                        encryptionService.encrypt(renderApiKey.trim()));
                credentials.setRenderOwnerId(validatedOwnerId);
            }

            credentialsRepository.save(credentials);

            return getConnectionStatus(credentials);
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Boolean> getConnectionStatus() {

        Long userId = currentUserProvider.getCurrentUserId();

        return credentialsRepository.findByUserId(userId)
                .map(this::getConnectionStatus)
                .orElseGet(() -> {
                    Map<String, Boolean> status =
                            new LinkedHashMap<>();
                    status.put("gemini", false);
                    status.put("github", false);
                    status.put("vercel", false);
                    status.put("render", false);
                    return status;
                });
    }

    private Map<String, Boolean> getConnectionStatus(
            UserCredentials credentials) {

        Map<String, Boolean> status = new LinkedHashMap<>();

        status.put("gemini",
                hasValue(credentials.getGeminiApiKey()));

        status.put("github",
                hasValue(credentials.getGithubToken()));

        status.put("vercel",
                hasValue(credentials.getVercelToken()));

        status.put("render",
                hasValue(credentials.getRenderApiKey()));

        return status;
    }

    @Transactional(readOnly = true)
    public String getGeminiApiKey(Long userId) {
        return getDecryptedCredential(
                userId, CredentialType.GEMINI);
    }

    @Transactional(readOnly = true)
    public String getGithubToken(Long userId) {
        return getDecryptedCredential(
                userId, CredentialType.GITHUB);
    }

    @Transactional(readOnly = true)
    public String getVercelToken(Long userId) {
        return getDecryptedCredential(
                userId, CredentialType.VERCEL);
    }

    @Transactional(readOnly = true)
    public String getRenderApiKey(Long userId) {
        return getDecryptedCredential(
                userId, CredentialType.RENDER);
    }

    @Transactional(readOnly = true)
    public String getRenderOwnerId(Long userId) {
        return credentialsRepository.findByUserId(userId)
                .map(UserCredentials::getRenderOwnerId)
                .filter(this::hasValue)
                .orElse(null);
    }

    @Transactional
    public void saveRenderOwnerId(Long userId, String ownerId) {
        if (!hasValue(ownerId)) return;
        credentialsRepository.findByUserId(userId).ifPresent(credentials -> {
            credentials.setRenderOwnerId(ownerId.trim());
            credentialsRepository.save(credentials);
        });
    }

    private String getDecryptedCredential(
            Long userId, CredentialType type) {

        UserCredentials credentials =
                credentialsRepository.findByUserId(userId)
                        .orElseThrow(() ->
                                new IllegalStateException(
                                        "Credentials not configured"));

        String encryptedValue = switch (type) {
            case GEMINI -> credentials.getGeminiApiKey();
            case GITHUB -> credentials.getGithubToken();
            case VERCEL -> credentials.getVercelToken();
            case RENDER -> credentials.getRenderApiKey();
        };

        if (!hasValue(encryptedValue)) {
            throw new IllegalStateException(
                    type.name() + " credential is not configured");
        }

        return encryptionService.decrypt(encryptedValue);
    }

    private String validateRenderKeyAndFetchOwnerId(String apiKey) {
        try {
            List<?> response = renderClient.get()
                    .uri("/owners?limit=1")
                    .header("Authorization", "Bearer " + apiKey)
                    .retrieve()
                    .body(List.class);

            if (response != null) {
                for (Object item : response) {
                    if (item instanceof Map<?, ?> row
                            && row.get("owner") instanceof Map<?, ?> owner) {
                        Object id = owner.get("id");
                        if (id != null && !String.valueOf(id).isBlank()) {
                            return String.valueOf(id);
                        }
                    }
                }
            }
            throw new IllegalArgumentException(
                    "No Render workspace was found for this API key.");
        } catch (RestClientResponseException ex) {
            int code = ex.getStatusCode().value();
            if (code == 401 || code == 403) {
                throw new IllegalArgumentException(
                        "Invalid Render API key. Check your key in Render Account Settings.");
            }
            if (code == 429) {
                throw new IllegalStateException(
                        "Render API rate limit reached while verifying the key. Try again shortly.");
            }
            throw new IllegalStateException(
                    "Unable to verify Render API key: " + ex.getStatusCode(), ex);
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException(
                    "Unable to verify Render API key right now. Try again shortly.", ex);
        }
    }

    private boolean hasGeminiKeyChanged(
            UserCredentials credentials,
            String newGeminiKey) {
        String encryptedExistingKey = credentials.getGeminiApiKey();
        if (!hasValue(encryptedExistingKey)) {
            return true;
        }

        try {
            String existingGeminiKey = encryptionService.decrypt(encryptedExistingKey);
            return !newGeminiKey.equals(existingGeminiKey);
        } catch (RuntimeException ex) {
            // If the old value cannot be decrypted, treat the replacement as new.
            return true;
        }
    }

    private boolean hasValue(String value) {
        return value != null && !value.isBlank();
    }

    private enum CredentialType {
        GEMINI, GITHUB, VERCEL, RENDER
    }
}