package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.constants.ProjectStatus;
import com.example.Code.Architect.dto.request.VercelDeployRequest;
import com.example.Code.Architect.dto.request.VercelStatusRequest;
import com.example.Code.Architect.dto.response.VercelDeploymentResponse;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.DeploymentAlertService;
import com.example.Code.Architect.service.UserCredentialsService;
import com.example.Code.Architect.service.VercelIntegrationService;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class VercelIntegrationServiceImpl implements VercelIntegrationService {

    private static final Pattern GITHUB_REPO_URL =
            Pattern.compile("github\\.com[:/]([^/]+)/([^/?#]+?)(?:\\.git)?/?$");

    private final ProjectRepository projectRepository;
    private final GeneratedFileRepository generatedFileRepository;
    private final CurrentUserProvider currentUserProvider;
    private final UserCredentialsService credentialsService;
    private final RestClient restClient;
    private final RestClient githubClient;
    private final DeploymentAlertService alertService;

    private com.example.Code.Architect.service.ProjectEnvVarService envVarService;

    @org.springframework.beans.factory.annotation.Autowired
    public void setEnvVarService(com.example.Code.Architect.service.ProjectEnvVarService envVarService) {
        this.envVarService = envVarService;
    }

    public VercelIntegrationServiceImpl(
            ProjectRepository projectRepository,
            GeneratedFileRepository generatedFileRepository,
            CurrentUserProvider currentUserProvider,
            UserCredentialsService credentialsService,
            DeploymentAlertService alertService) {

        this.alertService = alertService;
        this.projectRepository = projectRepository;
        this.generatedFileRepository = generatedFileRepository;
        this.currentUserProvider = currentUserProvider;
        this.credentialsService = credentialsService;

        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        JdkClientHttpRequestFactory requestFactory =
                new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(30));

        this.restClient = RestClient.builder()
                .baseUrl("https://api.vercel.com")
                .requestFactory(requestFactory)
                .build();

        this.githubClient = RestClient.builder()
                .baseUrl("https://api.github.com")
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .requestFactory(requestFactory)
                .build();
    }

    // =========================================================
    // DEPLOY PROJECT
    // =========================================================

    @Override
    public VercelDeploymentResponse deployProject(
            Long projectId,
            VercelDeployRequest request) {
        return deployForUser(
                currentUserProvider.getCurrentUserId(),
                projectId,
                request,
                null
        );
    }

    @Override
    public VercelDeploymentResponse deployForUser(
            Long userId,
            Long projectId,
            VercelDeployRequest request,
            String backendApiUrl) {

        Project project = getOwnedProject(projectId, userId);

        if (project.getGithubUrl() == null || project.getGithubUrl().isBlank()
                || !ProjectStatus.GITHUB_PUSHED.equals(project.getGithubStatus())) {
            throw new IllegalStateException(
                    "Push the latest project files to GitHub before deploying to Vercel.");
        }

        if (!ProjectStatus.GENERATED.equals(project.getStatus())
                && !ProjectStatus.PUSHED.equals(project.getStatus())
                && !ProjectStatus.DEPLOYED.equals(project.getStatus())
                && !ProjectStatus.FAILED.equals(project.getStatus())) {
            throw new IllegalStateException(
                    "Project must be generated and pushed to GitHub before deployment.");
        }

        String vercelToken = credentialsService.getVercelToken(userId);
        if (vercelToken == null || vercelToken.isBlank()) {
            throw new IllegalStateException(
                    "Vercel token not found. Please connect your Vercel account.");
        }

        String githubToken = credentialsService.getGithubToken(userId);
        if (githubToken == null || githubToken.isBlank()) {
            throw new IllegalStateException(
                    "GitHub token not found. Please connect your GitHub account.");
        }

        String projectName = resolveProjectName(project, request);
        List<GeneratedFile> generatedFiles =
                generatedFileRepository.findByProjectId(projectId);

        if (generatedFiles == null || generatedFiles.isEmpty()) {
            throw new IllegalStateException(
                    "No generated files found. Generate and push the project first.");
        }

        Map<String, Object> projectSettings = buildProjectSettings(generatedFiles);

        projectRepository.updateVercelState(
                projectId,
                ProjectStatus.VERCEL_DEPLOYING,
                projectName,
                null,
                null,
                null
        );

        try {
            Map<String, String> githubRepository =
                    resolveGitHubRepository(githubToken, project);

            String owner = githubRepository.get("owner");
            String repositoryName = githubRepository.get("name");
            String branch = githubRepository.get("defaultBranch");
            String repositoryId = githubRepository.get("repoId");
            if (repositoryId == null || repositoryId.isBlank()) {
                throw new IllegalStateException(
                        "GitHub repository ID is missing; cannot create Vercel deployment.");
            }

            Map<String, Object> vercelProject =
                    ensureVercelProjectExists(vercelToken, projectName);

            String vercelProjectId = getText(vercelProject, "id");
            if (vercelProjectId == null || vercelProjectId.isBlank()) {
                throw new IllegalStateException(
                        "Vercel did not return a project ID for " + projectName);
            }

            String apiUrl = (backendApiUrl != null && !backendApiUrl.isBlank())
                    ? backendApiUrl.trim()
                    : project.getRenderLiveUrl();
            if (apiUrl != null && !apiUrl.isBlank()) {
                upsertFrontendApiUrlEnvVars(vercelToken, vercelProjectId, apiUrl);
            }

            upsertUserEnvVars(vercelToken, vercelProjectId, projectId);

            Map<String, Object> deploymentResponse = createVercelDeployment(
                    vercelToken,
                    projectName,
                    vercelProjectId,
                    owner,
                    repositoryName,
                    repositoryId,
                    branch,
                    projectSettings,
                    request
            );

            String deploymentId = getText(deploymentResponse, "id");
            String deploymentUrl = normalizeUrl(pickDeploymentUrl(deploymentResponse));
            String readyState = getText(deploymentResponse, "readyState");
            String deploymentStatus = getText(deploymentResponse, "status");

            if (deploymentId == null || deploymentId.isBlank()) {
                throw new IllegalStateException(
                        "Vercel did not return a deployment ID.");
            }

            String mappedStatus = mapReadyState(readyState);
            projectRepository.updateVercelState(
                    projectId,
                    mappedStatus,
                    projectName,
                    deploymentId,
                    deploymentUrl,
                    null
            );

            return new VercelDeploymentResponse(
                    deploymentId,
                    projectName,
                    deploymentUrl,
                    deploymentStatus,
                    readyState
            );

        } catch (Exception ex) {
            String message = getErrorMessage(ex);
            projectRepository.updateVercelState(
                    projectId,
                    ProjectStatus.VERCEL_FAILED,
                    projectName,
                    null,
                    null,
                    message
            );
            throw new IllegalStateException(
                    "Vercel GitHub deployment failed: " + message, ex);
        }
    }

    @Override
    public VercelDeploymentResponse upsertBackendUrlAndRedeploy(
            Long userId,
            Long projectId,
            VercelDeployRequest request,
            String backendApiUrl) {
        return deployForUser(userId, projectId, request, backendApiUrl);
    }

    private Map<String, Object> createVercelDeployment(
            String vercelToken,
            String projectName,
            String vercelProjectId,
            String owner,
            String repositoryName,
            String repositoryId,
            String branch,
            Map<String, Object> projectSettings,
            VercelDeployRequest request) {

        Map<String, Object> gitSource = new LinkedHashMap<>();
        gitSource.put("type", "github");
        gitSource.put("org", owner);
        gitSource.put("repo", repositoryName);
        gitSource.put("repoId", repositoryId);
        gitSource.put("ref", branch);

        Map<String, Object> deploymentRequest = new LinkedHashMap<>();
        deploymentRequest.put("name", projectName);
        deploymentRequest.put("project", vercelProjectId);
        deploymentRequest.put("gitSource", gitSource);
        deploymentRequest.put("projectSettings", projectSettings);

        if (request == null || request.isProduction()) {
            deploymentRequest.put("target", "production");
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> deploymentResponse = restClient.post()
                .uri("/v13/deployments?forceNew=1")
                .header("Authorization", "Bearer " + vercelToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(deploymentRequest)
                .retrieve()
                .body(Map.class);

        if (deploymentResponse == null) {
            throw new IllegalStateException(
                    "Vercel returned an empty deployment response.");
        }
        return deploymentResponse;
    }

    private void upsertUserEnvVars(String vercelToken, String vercelProjectId, Long projectId) {
        if (envVarService == null) return;
        try {
            Map<String, String> values = envVarService.resolve(projectId, "FRONTEND");
            if (values.isEmpty()) return;
            List<String> targets = List.of("production", "preview", "development");
            List<Map<String, Object>> body = new ArrayList<>();
            values.forEach((key, value) -> body.add(
                    Map.of("key", key, "value", value, "type", "encrypted", "target", targets)));
            restClient.post()
                    .uri("/v10/projects/{idOrName}/env?upsert=true", vercelProjectId)
                    .header("Authorization", "Bearer " + vercelToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ignored) {
            // Non-fatal: deployment proceeds even if the env upsert is blocked.
        }
    }

    private void upsertFrontendApiUrlEnvVars(
            String vercelToken,
            String vercelProjectId,
            String apiUrl) {
        try {
            List<String> targets = List.of("production", "preview", "development");
            List<Map<String, Object>> vars = List.of(
                    Map.of("key", "VITE_API_URL", "value", apiUrl, "type", "plain", "target", targets),
                    Map.of("key", "REACT_APP_API_URL", "value", apiUrl, "type", "plain", "target", targets),
                    Map.of("key", "NEXT_PUBLIC_API_URL", "value", apiUrl, "type", "plain", "target", targets)
            );
            restClient.post()
                    .uri("/v10/projects/{idOrName}/env?upsert=true", vercelProjectId)
                    .header("Authorization", "Bearer " + vercelToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(vars)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ignored) {
            // Non-fatal: deployment proceeds even if Vercel env upsert is blocked.
        }
    }

    private String mapReadyState(String readyState) {
        if (readyState == null) return ProjectStatus.VERCEL_DEPLOYING;
        return switch (readyState.toUpperCase()) {
            case "READY" -> ProjectStatus.VERCEL_DEPLOYED;
            case "ERROR", "CANCELED", "CANCELLED" -> ProjectStatus.VERCEL_FAILED;
            default -> ProjectStatus.VERCEL_DEPLOYING;
        };
    }

    // =========================================================
    // CHECK DEPLOYMENT STATUS
    // =========================================================

    @Override
    public VercelDeploymentResponse getDeploymentStatus(
            Long projectId,
            VercelStatusRequest request) {

        Long userId = currentUserProvider.getCurrentUserId();
        Project project = getOwnedProject(projectId);

        String token = credentialsService.getVercelToken(userId);
        if (token == null || token.isBlank()) {
            throw new IllegalStateException("Vercel token not found.");
        }

        String deploymentId =
                request != null
                        && request.getDeploymentId() != null
                        && !request.getDeploymentId().isBlank()
                        ? request.getDeploymentId().trim()
                        : project.getVercelDeploymentId();

        if (deploymentId == null || deploymentId.isBlank()) {
            throw new IllegalArgumentException(
                    "This project has no Vercel deployment yet.");
        }

        if (project.getVercelDeploymentId() == null
                || !project.getVercelDeploymentId().equals(deploymentId)) {
            throw new IllegalArgumentException(
                    "This deployment does not belong to the selected project.");
        }

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> response = restClient.get()
                    .uri("/v13/deployments/{deploymentId}", deploymentId)
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(Map.class);

            if (response == null) {
                throw new IllegalStateException(
                        "Vercel returned an empty status response.");
            }

            String url = normalizeUrl(pickDeploymentUrl(response));
            String readyState = getText(response, "readyState");
            String status = getText(response, "status");
            String before = project.getVercelStatus();

            updateDeploymentLifecycle(project, readyState, url);
            projectRepository.save(project);

            String after = project.getVercelStatus();
            if (!Objects.equals(before, after)
                    && (ProjectStatus.VERCEL_DEPLOYED.equals(after)
                    || ProjectStatus.VERCEL_FAILED.equals(after))) {
                alertService.deploymentFinished(
                        project.getUserId(),
                        project.getName(),
                        ProjectStatus.VERCEL_DEPLOYED.equals(after),
                        url,
                        project.getVercelErrorMessage()
                );
            }

            return new VercelDeploymentResponse(
                    getText(response, "id"),
                    getText(response, "name"),
                    url,
                    status,
                    readyState
            );

        } catch (Exception ex) {
            throw new IllegalStateException(
                    "Unable to retrieve Vercel deployment status: "
                            + getErrorMessage(ex),
                    ex);
        }
    }

    // =========================================================
    // ROLLBACK
    // =========================================================

    @Override
    public VercelDeploymentResponse rollbackToDeployment(Long projectId, String deploymentId) {
        Project project = getOwnedProject(projectId);
        String token = requireVercelToken();
        String vercelName = resolveStoredVercelName(project);

        if (deploymentId == null || deploymentId.isBlank()) {
            throw new IllegalArgumentException("Deployment id is required.");
        }

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> target = restClient.get()
                    .uri("/v13/deployments/{id}", deploymentId)
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(Map.class);

            String readyState = getText(target, "readyState");
            if (!"READY".equalsIgnoreCase(readyState)) {
                throw new IllegalArgumentException("You can only roll back to a deployment that finished successfully.");
            }

            restClient.post()
                    .uri("/v10/projects/{project}/promote/{deployment}", vercelName, deploymentId)
                    .header("Authorization", "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of())
                    .retrieve()
                    .toBodilessEntity();

            String url = normalizeUrl(pickDeploymentUrl(target));
            projectRepository.updateVercelState(
                    projectId, ProjectStatus.VERCEL_DEPLOYED, vercelName, deploymentId, url, null);

            return new VercelDeploymentResponse(deploymentId, vercelName, url, "READY", readyState);
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException("Vercel rollback failed: " + getErrorMessage(ex), ex);
        }
    }

    // =========================================================
    // DEPLOYMENT HISTORY & BUILD LOGS
    // =========================================================

    @Override
    public List<Map<String, Object>> listDeployments(Long projectId) {
        Project project = getOwnedProject(projectId);
        String token = requireVercelToken();
        String vercelName = resolveStoredVercelName(project);

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> response = restClient.get()
                    .uri("/v6/deployments?projectId={name}&limit=20", vercelName)
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(Map.class);

            Object list = response == null ? null : response.get("deployments");
            List<Map<String, Object>> result = new ArrayList<>();
            if (list instanceof List<?> items) {
                for (Object item : items) {
                    if (!(item instanceof Map<?, ?> d)) continue;
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", d.get("uid"));
                    row.put("url", normalizeUrl(d.get("url") == null ? null : String.valueOf(d.get("url"))));
                    row.put("state", d.get("state") != null ? d.get("state") : d.get("readyState"));
                    row.put("target", d.get("target"));
                    row.put("createdAt", d.get("created") != null ? d.get("created") : d.get("createdAt"));
                    Object meta = d.get("meta");
                    if (meta instanceof Map<?, ?> m) {
                        row.put("commitMessage", m.get("githubCommitMessage"));
                        row.put("commitRef", m.get("githubCommitRef"));
                        row.put("commitSha", m.get("githubCommitSha"));
                    }
                    result.add(row);
                }
            }
            return result;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) return List.of();
            throw new IllegalStateException("Unable to load Vercel deployments: " + getErrorMessage(ex), ex);
        }
    }

    @Override
    public List<Map<String, Object>> getDeploymentLogs(Long projectId, String deploymentId) {
        Project project = getOwnedProject(projectId);
        String token = requireVercelToken();
        String vercelName = resolveStoredVercelName(project);

        if (deploymentId == null || !deploymentId.matches("[A-Za-z0-9_-]{1,64}")) {
            throw new IllegalArgumentException("Invalid deployment ID.");
        }

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> deployment = restClient.get()
                    .uri("/v13/deployments/{id}", deploymentId)
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(Map.class);
            if (deployment == null || !vercelName.equals(String.valueOf(deployment.get("name")))) {
                throw new IllegalArgumentException("This deployment does not belong to the selected project.");
            }

            List<?> events = restClient.get()
                    .uri("/v3/deployments/{id}/events?builds=1&limit=-1", deploymentId)
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(List.class);

            List<Map<String, Object>> lines = new ArrayList<>();
            if (events != null) {
                for (Object event : events) {
                    if (!(event instanceof Map<?, ?> e)) continue;
                    Object text = e.get("text");
                    if (text == null && e.get("payload") instanceof Map<?, ?> payload) {
                        text = payload.get("text");
                    }
                    if (text == null || String.valueOf(text).isBlank()) continue;
                    Map<String, Object> line = new LinkedHashMap<>();
                    line.put("type", e.get("type"));
                    line.put("created", e.get("created"));
                    line.put("text", String.valueOf(text));
                    lines.add(line);
                    if (lines.size() >= 2000) break;
                }
            }
            return lines;
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException("Unable to load Vercel build logs: " + getErrorMessage(ex), ex);
        }
    }

    private String resolveStoredVercelName(Project project) {
        if (project.getVercelProjectName() != null && !project.getVercelProjectName().isBlank()) {
            return project.getVercelProjectName();
        }
        return createProjectSlug(project.getName());
    }

    private String requireVercelToken() {
        String token = credentialsService.getVercelToken(currentUserProvider.getCurrentUserId());
        if (token == null || token.isBlank()) {
            throw new IllegalStateException("Vercel token not found. Please connect your Vercel account.");
        }
        return token;
    }

    // =========================================================
    // CENTRALIZED DEPLOYMENT STATUS MANAGEMENT
    // =========================================================

    private void updateDeploymentLifecycle(
            Project project,
            String readyState,
            String deploymentUrl) {

        if (readyState == null) {
            project.setVercelStatus(ProjectStatus.VERCEL_DEPLOYING);
            return;
        }

        switch (readyState.toUpperCase()) {
            case "READY":
                project.setStatus(ProjectStatus.DEPLOYED);
                project.setVercelStatus(ProjectStatus.VERCEL_DEPLOYED);
                if (deploymentUrl != null && !deploymentUrl.isBlank()) {
                    project.setLiveUrl(deploymentUrl);
                }
                project.setVercelErrorMessage(null);
                project.setFailedStage(null);
                project.setFailureMessage(null);
                break;

            case "ERROR":
            case "CANCELED":
            case "CANCELLED":
                markDeploymentFailed(
                        project,
                        "VERCEL_DEPLOY",
                        "Vercel deployment state: " + readyState
                );
                break;

            default:
                project.setVercelStatus(ProjectStatus.VERCEL_DEPLOYING);
                break;
        }
    }

    private void markDeploymentFailed(
            Project project,
            String failedStage,
            String failureMessage) {

        String message = (failureMessage == null || failureMessage.isBlank())
                ? "Vercel deployment failed."
                : failureMessage;

        project.setVercelStatus(ProjectStatus.VERCEL_FAILED);
        project.setVercelErrorMessage(message);
        project.setFailedStage(failedStage);
        project.setFailureMessage(message);
        projectRepository.save(project);
    }

    // =========================================================
    // PROJECT ACCESS
    // =========================================================

    private Project getOwnedProject(Long projectId) {
        return getOwnedProject(projectId, currentUserProvider.getCurrentUserId());
    }

    private Project getOwnedProject(Long projectId, Long userId) {
        return projectRepository
                .findByIdAndUserId(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId));
    }

    // =========================================================
    // GITHUB REPOSITORY RESOLUTION
    // =========================================================

    private Map<String, String> resolveGitHubRepository(
            String githubToken,
            Project project) {

        try {
            String owner = null;
            String repoSlug = null;

            Matcher matcher = project.getGithubUrl() == null
                    ? null
                    : GITHUB_REPO_URL.matcher(project.getGithubUrl().trim());
            if (matcher != null && matcher.find()) {
                owner = matcher.group(1);
                repoSlug = matcher.group(2);
            }

            if (owner == null || owner.isBlank() || repoSlug == null || repoSlug.isBlank()) {
                @SuppressWarnings("unchecked")
                Map<String, Object> user = githubClient.get()
                        .uri("/user")
                        .header("Authorization", "Bearer " + githubToken)
                        .retrieve()
                        .body(Map.class);

                owner = getText(user, "login");
                if (owner == null || owner.isBlank()) {
                    throw new IllegalStateException(
                            "GitHub did not return the authenticated username.");
                }
                repoSlug = createProjectSlug(project.getName());
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> repository = githubClient.get()
                    .uri("/repos/{owner}/{repo}", owner, repoSlug)
                    .header("Authorization", "Bearer " + githubToken)
                    .retrieve()
                    .body(Map.class);

            if (repository == null) {
                throw new IllegalStateException(
                        "GitHub repository was not found: " + owner + "/" + repoSlug);
            }

            String repositoryName = getText(repository, "name");
            String defaultBranch = getText(repository, "default_branch");
            String repositoryId = getText(repository, "id");

            if (repositoryName == null || repositoryName.isBlank()) {
                repositoryName = repoSlug;
            }
            if (defaultBranch == null || defaultBranch.isBlank()) {
                defaultBranch = "main";
            }
            if (repositoryId == null || repositoryId.isBlank()) {
                throw new IllegalStateException(
                        "GitHub repository response did not include its numeric ID.");
            }

            Map<String, String> result = new LinkedHashMap<>();
            result.put("owner", owner);
            result.put("name", repositoryName);
            result.put("defaultBranch", defaultBranch);
            result.put("repoId", repositoryId);
            return result;

        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "Unable to access the GitHub repository. Confirm that the "
                            + "repository was pushed and that your GitHub token can read it. "
                            + ex.getStatusCode() + " - "
                            + ex.getResponseBodyAsString(), ex);
        }
    }

    // =========================================================
    // VERCEL PROJECT CREATION / REUSE
    // =========================================================

    private Map<String, Object> ensureVercelProjectExists(
            String token,
            String projectName) {

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> existingProject = restClient.get()
                    .uri("/v9/projects/{projectName}", projectName)
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(Map.class);

            if (existingProject != null) {
                return existingProject;
            }
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() != 404) {
                throw new IllegalStateException(
                        "Unable to check Vercel project: " + ex.getResponseBodyAsString(), ex);
            }
        }

        Map<String, Object> projectRequest = new LinkedHashMap<>();
        projectRequest.put("name", projectName);

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> createdProject = restClient.post()
                    .uri("/v11/projects")
                    .header("Authorization", "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(projectRequest)
                    .retrieve()
                    .body(Map.class);

            if (createdProject == null) {
                throw new IllegalStateException("Vercel returned an empty project response.");
            }
            return createdProject;

        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 409) {
                @SuppressWarnings("unchecked")
                Map<String, Object> existingProject = restClient.get()
                        .uri("/v9/projects/{projectName}", projectName)
                        .header("Authorization", "Bearer " + token)
                        .retrieve()
                        .body(Map.class);
                if (existingProject != null) {
                    return existingProject;
                }
            }

            throw new IllegalStateException(
                    "Unable to create Vercel project: "
                            + ex.getStatusCode() + " - "
                            + ex.getResponseBodyAsString(), ex);
        }
    }

    // =========================================================
    // PROJECT NAME
    // =========================================================

    private String createProjectSlug(String projectName) {
        if (projectName == null || projectName.isBlank()) {
            return "code-architect-project";
        }

        String slug = projectName
                .toLowerCase()
                .replaceAll("[^a-z0-9-]", "-")
                .replaceAll("-+", "-")
                .replaceAll("^-|-$", "");

        if (slug.isBlank()) {
            slug = "code-architect-project";
        }

        if (slug.length() > 100) {
            slug = slug.substring(0, 100);
        }

        return slug;
    }

    // =========================================================
    // URL NORMALIZATION
    // =========================================================

    private String normalizeUrl(String url) {
        if (url == null || url.isBlank()) {
            return null;
        }
        if (!url.startsWith("http")) {
            return "https://" + url;
        }
        return url;
    }

    // =========================================================
    // JSON RESPONSE HELPERS
    // =========================================================

    private String getText(Map<String, Object> node, String fieldName) {
        if (node == null) {
            return null;
        }
        Object value = node.get(fieldName);
        return value == null ? null : String.valueOf(value);
    }

    // =========================================================
    // PROJECT NAME / SETTINGS / URL HELPERS
    // =========================================================

    private String resolveProjectName(Project project, VercelDeployRequest request) {
        if (request != null
                && request.getProjectName() != null
                && !request.getProjectName().isBlank()) {
            return createProjectSlug(request.getProjectName());
        }
        return createProjectSlug(project.getName());
    }

    private Map<String, Object> buildProjectSettings(List<GeneratedFile> files) {
        Map<String, String> contentByPath = new HashMap<>();

        for (GeneratedFile file : files) {
            if (file.getFilePath() == null) {
                continue;
            }
            String path = file.getFilePath().replace("\\", "/").trim();
            contentByPath.put(path, file.getFileContent() == null ? "" : file.getFileContent());
        }

        String root = null;
        for (String candidate : List.of("", "frontend/", "client/", "web/")) {
            if (contentByPath.containsKey(candidate + "package.json")) {
                root = candidate;
                break;
            }
        }

        Map<String, Object> settings = new HashMap<>();

        if (root == null) {
            if (!contentByPath.containsKey("index.html")) {
                throw new IllegalArgumentException(
                        "No frontend package.json or root index.html found.");
            }
            settings.put("framework", null);
            settings.put("buildCommand", null);
            settings.put("installCommand", null);
            settings.put("outputDirectory", ".");
            return settings;
        }

        String packageJson = contentByPath.get(root + "package.json");
        String lowerPackageJson = packageJson.toLowerCase();

        String framework;
        String buildCommand = "npm run build";
        String outputDirectory = "dist";

        if (lowerPackageJson.contains("\"next\"")) {
            framework = "nextjs";
            outputDirectory = null;
        } else if (lowerPackageJson.contains("\"vite\"")) {
            framework = "vite";
            outputDirectory = "dist";
        } else if (lowerPackageJson.contains("\"react-scripts\"")) {
            framework = "create-react-app";
            outputDirectory = "build";
        } else if (lowerPackageJson.contains("\"@angular/core\"")) {
            framework = "angular";
            outputDirectory = "dist";
        } else {
            throw new IllegalArgumentException(
                    "Unsupported frontend framework. "
                            + "Currently supported: Vite, Next.js, "
                            + "Create React App and Angular.");
        }

        if (!root.isEmpty()) {
            settings.put("rootDirectory", root.substring(0, root.length() - 1));
        }

        settings.put("framework", framework);
        settings.put("buildCommand", buildCommand);
        settings.put("installCommand", "npm install");

        if (outputDirectory != null) {
            settings.put("outputDirectory", outputDirectory);
        }

        return settings;
    }

    private String pickDeploymentUrl(Map<String, Object> deployment) {
        Object aliasesValue = deployment == null ? null : deployment.get("alias");

        if (aliasesValue instanceof List<?> aliases) {
            for (Object alias : aliases) {
                if (alias != null && !String.valueOf(alias).isBlank()) {
                    return String.valueOf(alias);
                }
            }
        }

        return getText(deployment, "url");
    }

    private String getErrorMessage(Exception ex) {
        if (ex instanceof RestClientResponseException responseException) {
            return responseException.getStatusCode()
                    + " - "
                    + responseException.getResponseBodyAsString();
        }
        return ex.getMessage() == null
                ? "Unknown Vercel error."
                : ex.getMessage();
    }
}