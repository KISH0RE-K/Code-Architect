package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.constants.ProjectStatus;
import com.example.Code.Architect.dto.request.RenderDeployRequest;
import com.example.Code.Architect.dto.request.RenderStatusRequest;
import com.example.Code.Architect.dto.response.RenderDeploymentResponse;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.RenderIntegrationService;
import com.example.Code.Architect.service.UserCredentialsService;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class RenderIntegrationServiceImpl implements RenderIntegrationService {

    private static final Pattern GITHUB_REPO_URL =
            Pattern.compile("github\\.com[:/]([^/]+)/([^/?#]+?)(?:\\.git)?/?$");

    private final ProjectRepository projectRepository;
    private final GeneratedFileRepository generatedFileRepository;
    private final CurrentUserProvider currentUserProvider;
    private final UserCredentialsService credentialsService;
    private final RestClient renderClient;
    private final RestClient githubClient;

    private com.example.Code.Architect.service.ProjectEnvVarService envVarService;

    @org.springframework.beans.factory.annotation.Autowired
    public void setEnvVarService(com.example.Code.Architect.service.ProjectEnvVarService envVarService) {
        this.envVarService = envVarService;
    }

    public RenderIntegrationServiceImpl(
            ProjectRepository projectRepository,
            GeneratedFileRepository generatedFileRepository,
            CurrentUserProvider currentUserProvider,
            UserCredentialsService credentialsService) {
        this.projectRepository = projectRepository;
        this.generatedFileRepository = generatedFileRepository;
        this.currentUserProvider = currentUserProvider;
        this.credentialsService = credentialsService;

        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(30));

        this.renderClient = RestClient.builder()
                .baseUrl("https://api.render.com/v1")
                .defaultHeader("Accept", "application/json")
                .requestFactory(requestFactory)
                .build();

        this.githubClient = RestClient.builder()
                .baseUrl("https://api.github.com")
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .requestFactory(requestFactory)
                .build();
    }

    @Override
    public RenderDeploymentResponse deployProject(Long projectId, RenderDeployRequest request) {
        Long userId = currentUserProvider.getCurrentUserId();
        return deployForUser(userId, projectId, request, null);
    }

    @Override
    public RenderDeploymentResponse deployForUser(
            Long userId,
            Long projectId,
            RenderDeployRequest request,
            String knownFrontendUrl) {

        Project project = getOwnedProject(projectId, userId);

        if (!hasText(project.getGithubUrl())
                || !ProjectStatus.GITHUB_PUSHED.equals(project.getGithubStatus())) {
            throw new IllegalStateException(
                    "Push the latest project files to GitHub before deploying to Render.");
        }

        String renderKey = credentialsService.getRenderApiKey(userId);
        String githubToken = credentialsService.getGithubToken(userId);

        List<GeneratedFile> files = generatedFileRepository.findByProjectId(projectId);
        if (files == null || files.isEmpty()) {
            throw new IllegalStateException("No generated files found for this project.");
        }

        BackendSpec backend = detectBackendSpec(files);
        if (backend == null) {
            throw new IllegalStateException(
                    "No backend manifest (pom.xml, package.json, or requirements.txt) found to deploy on Render.");
        }

        projectRepository.updateRenderState(
                projectId, ProjectStatus.RENDER_DEPLOYING,
                null, null, null, null, null, null, null, null);

        try {
            String ownerId = resolveOwnerId(userId, renderKey);
            Map<String, String> repoInfo = resolveGitHubRepository(githubToken, project);
            String repoOwner = repoInfo.get("owner");
            String repoName = repoInfo.get("name");
            String repoUrl = "https://github.com/" + repoOwner + "/" + repoName;
            String branch = repoInfo.get("defaultBranch");

            if ("docker".equals(backend.runtime) && !backend.hasDockerfile) {
                ensureDockerfileInGitHub(githubToken, repoOwner, repoName, branch,
                        projectId, backend.rootDir, backend.javaVersion);
            }

            String serviceName = resolveServiceName(project, request);
            Map<String, String> desiredEnvVars = buildEnvVars(request, project, knownFrontendUrl);

            String serviceId = project.getRenderServiceId();
            String serviceUrl = project.getRenderLiveUrl();
            String deployId;

            if (hasText(serviceId) && serviceExists(renderKey, serviceId)) {
                mergeAndPutEnvVars(renderKey, serviceId, desiredEnvVars);
                Map<String, Object> triggered = triggerDeploy(renderKey, serviceId);
                deployId = getText(triggered, "id");
                Map<String, Object> svc = fetchService(renderKey, serviceId);
                String live = extractServiceUrl(svc);
                if (hasText(live)) serviceUrl = live;
                String svcBranch = getText(svc, "branch");
                if (hasText(svcBranch)) branch = svcBranch;
            } else {
                Map<String, Object> existing = findServiceByName(renderKey, serviceName);
                if (existing != null) {
                    serviceId = getText(existing, "id");
                    serviceUrl = extractServiceUrl(existing);
                    mergeAndPutEnvVars(renderKey, serviceId, desiredEnvVars);
                    Map<String, Object> triggered = triggerDeploy(renderKey, serviceId);
                    deployId = getText(triggered, "id");
                } else {
                    Map<String, Object> created = createWebService(
                            renderKey, ownerId, serviceName, repoUrl, branch, backend, desiredEnvVars);
                    Map<?, ?> svc = created.get("service") instanceof Map<?, ?> m ? m : Map.of();
                    serviceId = getText(svc, "id");
                    serviceUrl = extractServiceUrl(svc);
                    deployId = getText(created, "deployId");
                    if (!hasText(deployId) && hasText(serviceId)) {
                        List<Map<String, Object>> deploys = fetchDeployList(renderKey, serviceId, 1);
                        if (!deploys.isEmpty()) deployId = getText(deploys.get(0), "id");
                    }
                }
            }

            if (!hasText(serviceId) || !hasText(deployId)) {
                throw new IllegalStateException("Render did not return a service ID or deploy ID.");
            }

            projectRepository.updateRenderState(
                    projectId, ProjectStatus.RENDER_DEPLOYING,
                    serviceId, serviceName, deployId, serviceUrl, branch, null, null, null);

            return new RenderDeploymentResponse(
                    serviceId, serviceName, deployId, serviceUrl,
                    ProjectStatus.RENDER_DEPLOYING, "created", branch,
                    project.getRenderCommitSha(), project.getRenderDeployedAt(), null);

        } catch (Exception ex) {
            String message = extractErrorMessage(ex);
            markRenderFailed(projectId, userId, message);
            throw new IllegalStateException("Render deployment failed: " + message, ex);
        }
    }

    @Override
    public void syncFrontendUrl(Long userId, String serviceId, String frontendUrl) {
        if (!hasText(serviceId) || !hasText(frontendUrl)) return;
        String renderKey = credentialsService.getRenderApiKey(userId);
        Map<String, String> patch = Map.of("FRONTEND_URL", frontendUrl.trim());
        mergeAndPutEnvVars(renderKey, serviceId, patch);
    }

    @Override
    public RenderDeploymentResponse getDeploymentStatus(Long projectId, RenderStatusRequest request) {
        Long userId = currentUserProvider.getCurrentUserId();
        Project project = getOwnedProject(projectId, userId);
        String renderKey = credentialsService.getRenderApiKey(userId);

        String serviceId = project.getRenderServiceId();
        if (!hasText(serviceId)) {
            throw new IllegalArgumentException("This project has no Render service yet.");
        }

        String deployId = (request != null && hasText(request.getDeploymentId()))
                ? request.getDeploymentId().trim()
                : project.getRenderDeploymentId();
        if (!hasText(deployId)) {
            throw new IllegalArgumentException("This project has no Render deployment yet.");
        }

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> deploy = renderClient.get()
                    .uri("/services/{serviceId}/deploys/{deployId}", serviceId, deployId)
                    .header("Authorization", "Bearer " + renderKey)
                    .retrieve()
                    .body(Map.class);

            if (deploy == null) {
                throw new IllegalStateException("Render returned an empty deploy status response.");
            }

            Map<String, Object> service = fetchService(renderKey, serviceId);
            String serviceUrl = extractServiceUrl(service);
            String branch = getText(service, "branch");
            String rawStatus = getText(deploy, "status");
            String mappedStatus = mapRenderStatus(rawStatus);

            String commitSha = project.getRenderCommitSha();
            if (deploy.get("commit") instanceof Map<?, ?> commit) {
                String id = getText(commit, "id");
                if (hasText(id)) commitSha = id;
            }
            String deployedAt = hasText(getText(deploy, "finishedAt"))
                    ? getText(deploy, "finishedAt")
                    : getText(deploy, "createdAt");

            String finalUrl = hasText(serviceUrl) ? serviceUrl : project.getRenderLiveUrl();
            String finalBranch = hasText(branch) ? branch : project.getRenderBranch();
            String finalDeployedAt = hasText(deployedAt) ? deployedAt : project.getRenderDeployedAt();
            String errorMessage = ProjectStatus.RENDER_FAILED.equals(mappedStatus)
                    ? "Render deployment state: " + rawStatus
                    : null;

            projectRepository.updateRenderState(
                    projectId,
                    mappedStatus,
                    serviceId,
                    project.getRenderServiceName(),
                    deployId,
                    finalUrl,
                    finalBranch,
                    commitSha,
                    finalDeployedAt,
                    errorMessage);

            return new RenderDeploymentResponse(
                    serviceId, project.getRenderServiceName(), deployId, finalUrl,
                    mappedStatus, rawStatus, finalBranch, commitSha,
                    finalDeployedAt, errorMessage);

        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException(
                    "Unable to retrieve Render deployment status: " + extractErrorMessage(ex), ex);
        }
    }

    @Override
    public List<Map<String, Object>> listDeployments(Long projectId) {
        Long userId = currentUserProvider.getCurrentUserId();
        Project project = getOwnedProject(projectId, userId);
        if (!hasText(project.getRenderServiceId())) {
            return List.of();
        }
        String renderKey = credentialsService.getRenderApiKey(userId);
        try {
            List<Map<String, Object>> deploys =
                    fetchDeployList(renderKey, project.getRenderServiceId(), 20);
            List<Map<String, Object>> result = new ArrayList<>();
            for (Map<String, Object> d : deploys) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("id", d.get("id"));
                row.put("url", project.getRenderLiveUrl());
                row.put("state", String.valueOf(d.get("status") == null ? "" : d.get("status")).toUpperCase());
                row.put("target", "production");
                row.put("createdAt", d.get("createdAt"));
                row.put("finishedAt", d.get("finishedAt"));
                row.put("commitRef", project.getRenderBranch());
                if (d.get("commit") instanceof Map<?, ?> commit) {
                    row.put("commitSha", commit.get("id"));
                    row.put("commitMessage", commit.get("message"));
                }
                result.add(row);
            }
            return result;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) return List.of();
            throw new IllegalStateException("Unable to load Render deployments: " + extractErrorMessage(ex), ex);
        }
    }

    @Override
    public RenderDeploymentResponse rollbackToDeployment(Long projectId, String deployId) {
        Long userId = currentUserProvider.getCurrentUserId();
        Project project = getOwnedProject(projectId, userId);

        if (!hasText(project.getRenderServiceId())) {
            throw new IllegalStateException("This project has no Render service to roll back.");
        }
        if (!hasText(deployId)) {
            throw new IllegalArgumentException("Deploy id is required.");
        }

        String renderKey = credentialsService.getRenderApiKey(userId);
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> result = renderClient.post()
                    .uri("/services/{serviceId}/rollback", project.getRenderServiceId())
                    .header("Authorization", "Bearer " + renderKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("deployId", deployId))
                    .retrieve()
                    .body(Map.class);

            String newDeployId = result != null && hasText(getText(result, "id"))
                    ? getText(result, "id") : deployId;

            projectRepository.updateRenderState(
                    projectId, ProjectStatus.RENDER_DEPLOYING,
                    project.getRenderServiceId(), null, newDeployId, null, null, null, null, null);

            return new RenderDeploymentResponse(
                    project.getRenderServiceId(), project.getRenderServiceName(), newDeployId,
                    project.getRenderLiveUrl(), ProjectStatus.RENDER_DEPLOYING, "rollback",
                    project.getRenderBranch(), project.getRenderCommitSha(),
                    project.getRenderDeployedAt(), null);
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException("Render rollback failed: " + extractErrorMessage(ex), ex);
        }
    }

    @Override
    public List<Map<String, Object>> getLogs(Long projectId, String type) {
        Long userId = currentUserProvider.getCurrentUserId();
        Project project = getOwnedProject(projectId, userId);
        if (!hasText(project.getRenderServiceId())) {
            return List.of();
        }
        String renderKey = credentialsService.getRenderApiKey(userId);
        String ownerId = resolveOwnerId(userId, renderKey);

        try {
            String normalizedType = hasText(type) ? type.trim().toLowerCase() : "all";
            @SuppressWarnings("unchecked")
            Map<String, Object> response = renderClient.get()
                    .uri(uriBuilder -> {
                        var builder = uriBuilder.path("/logs")
                                .queryParam("ownerId", ownerId)
                                .queryParam("resource", project.getRenderServiceId())
                                .queryParam("limit", 100)
                                .queryParam("direction", "backward");
                        if ("build".equals(normalizedType) || "app".equals(normalizedType)
                                || "request".equals(normalizedType)) {
                            builder.queryParam("type", normalizedType);
                        }
                        return builder.build();
                    })
                    .header("Authorization", "Bearer " + renderKey)
                    .retrieve()
                    .body(Map.class);

            List<Map<String, Object>> lines = new ArrayList<>();
            if (response != null && response.get("logs") instanceof List<?> rawLogs) {
                for (Object item : rawLogs) {
                    if (!(item instanceof Map<?, ?> entry)) continue;
                    String text = getText(entry, "message");
                    if (!hasText(text)) continue;

                    String logType = extractLabel(entry.get("labels"), "type");
                    Map<String, Object> line = new LinkedHashMap<>();
                    line.put("type", hasText(logType) ? logType : "app");
                    line.put("created", getText(entry, "timestamp"));
                    line.put("text", text);
                    lines.add(line);
                }
            }
            Collections.reverse(lines); // oldest first for console readability
            return lines;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) return List.of();
            throw new IllegalStateException("Unable to load Render logs: " + extractErrorMessage(ex), ex);
        }
    }

    // =========================================================
    // RENDER API HELPERS
    // =========================================================

    private String resolveOwnerId(Long userId, String renderKey) {
        String cached = credentialsService.getRenderOwnerId(userId);
        if (hasText(cached)) return cached;

        List<?> response = renderClient.get()
                .uri("/owners?limit=1")
                .header("Authorization", "Bearer " + renderKey)
                .retrieve()
                .body(List.class);

        if (response != null) {
            for (Object item : response) {
                if (item instanceof Map<?, ?> row && row.get("owner") instanceof Map<?, ?> owner) {
                    String id = getText(owner, "id");
                    if (hasText(id)) {
                        credentialsService.saveRenderOwnerId(userId, id);
                        return id;
                    }
                }
            }
        }
        throw new IllegalStateException("No Render workspace found for your API key.");
    }

    private Map<String, Object> createWebService(
            String renderKey,
            String ownerId,
            String serviceName,
            String repoUrl,
            String branch,
            BackendSpec backend,
            Map<String, String> envVars) {

        Map<String, Object> envSpecific = new LinkedHashMap<>();
        if ("docker".equals(backend.runtime)) {
            envSpecific.put("dockerfilePath", "./Dockerfile");
            envSpecific.put("dockerContext", ".");
        } else {
            envSpecific.put("buildCommand", backend.buildCommand);
            envSpecific.put("startCommand", backend.startCommand);
        }

        Map<String, Object> serviceDetails = new LinkedHashMap<>();
        serviceDetails.put("plan", "free");
        serviceDetails.put("region", "oregon");
        serviceDetails.put("runtime", backend.runtime);
        serviceDetails.put("numInstances", 1);
        serviceDetails.put("envSpecificDetails", envSpecific);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "web_service");
        body.put("name", serviceName);
        body.put("ownerId", ownerId);
        body.put("repo", repoUrl);
        body.put("branch", branch);
        body.put("autoDeploy", "no");
        if (hasText(backend.rootDir)) {
            body.put("rootDir", backend.rootDir);
        }
        if (!envVars.isEmpty()) {
            List<Map<String, String>> envList = new ArrayList<>();
            envVars.forEach((k, v) -> envList.add(Map.of("key", k, "value", v)));
            body.put("envVars", envList);
        }
        body.put("serviceDetails", serviceDetails);

        @SuppressWarnings("unchecked")
        Map<String, Object> created = renderClient.post()
                .uri("/services")
                .header("Authorization", "Bearer " + renderKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(Map.class);
        if (created == null) {
            throw new IllegalStateException("Render returned an empty service response.");
        }
        return created;
    }

    private Map<String, Object> triggerDeploy(String renderKey, String serviceId) {
        @SuppressWarnings("unchecked")
        Map<String, Object> deploy = renderClient.post()
                .uri("/services/{serviceId}/deploys", serviceId)
                .header("Authorization", "Bearer " + renderKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("clearCache", "do_not_clear"))
                .retrieve()
                .body(Map.class);
        return deploy == null ? Map.of() : deploy;
    }

    private boolean serviceExists(String renderKey, String serviceId) {
        try {
            fetchService(renderKey, serviceId);
            return true;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) return false;
            throw ex;
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> fetchService(String renderKey, String serviceId) {
        Map<String, Object> service = renderClient.get()
                .uri("/services/{serviceId}", serviceId)
                .header("Authorization", "Bearer " + renderKey)
                .retrieve()
                .body(Map.class);
        return service == null ? Map.of() : service;
    }

    private Map<String, Object> findServiceByName(String renderKey, String name) {
        List<?> items = renderClient.get()
                .uri("/services?name={name}&limit=10", name)
                .header("Authorization", "Bearer " + renderKey)
                .retrieve()
                .body(List.class);
        if (items == null) return null;

        for (Object item : items) {
            if (item instanceof Map<?, ?> row && row.get("service") instanceof Map<?, ?> svc) {
                if (name.equalsIgnoreCase(getText(svc, "name"))) {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> matched = (Map<String, Object>) svc;
                    return matched;
                }
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> fetchDeployList(String renderKey, String serviceId, int limit) {
        List<?> raw = renderClient.get()
                .uri("/services/{serviceId}/deploys?limit={limit}", serviceId, limit)
                .header("Authorization", "Bearer " + renderKey)
                .retrieve()
                .body(List.class);
        List<Map<String, Object>> deploys = new ArrayList<>();
        if (raw != null) {
            for (Object item : raw) {
                if (item instanceof Map<?, ?> row && row.get("deploy") instanceof Map<?, ?> deploy) {
                    deploys.add((Map<String, Object>) deploy);
                }
            }
        }
        return deploys;
    }

    private void mergeAndPutEnvVars(String renderKey, String serviceId, Map<String, String> updates) {
        if (updates == null || updates.isEmpty()) return;

        Map<String, String> merged = new LinkedHashMap<>();
        List<?> existing = renderClient.get()
                .uri("/services/{serviceId}/env-vars", serviceId)
                .header("Authorization", "Bearer " + renderKey)
                .retrieve()
                .body(List.class);
        if (existing != null) {
            for (Object item : existing) {
                if (item instanceof Map<?, ?> row && row.get("envVar") instanceof Map<?, ?> env) {
                    String k = getText(env, "key");
                    String v = getText(env, "value");
                    if (hasText(k) && v != null) merged.put(k, v);
                }
            }
        }
        merged.putAll(updates);

        List<Map<String, String>> payload = new ArrayList<>();
        merged.forEach((k, v) -> payload.add(Map.of("key", k, "value", v)));

        renderClient.put()
                .uri("/services/{serviceId}/env-vars", serviceId)
                .header("Authorization", "Bearer " + renderKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .toBodilessEntity();
    }

    private Map<String, String> buildEnvVars(
            RenderDeployRequest request,
            Project project,
            String knownFrontendUrl) {
        Map<String, String> env = new LinkedHashMap<>();
        // Variables saved on the Environment screen come first...
        if (envVarService != null) {
            env.putAll(envVarService.resolve(project.getId(), "BACKEND"));
        }
        // ...values typed into this deploy request override them.
        if (request != null) {
            if (hasText(request.getDbUrl())) env.put("DB_URL", request.getDbUrl().trim());
            if (hasText(request.getDbUsername())) env.put("DB_USERNAME", request.getDbUsername().trim());
            if (hasText(request.getDbPassword())) env.put("DB_PASSWORD", request.getDbPassword());
        }
        String frontendUrl = hasText(knownFrontendUrl) ? knownFrontendUrl.trim() : project.getLiveUrl();
        if (hasText(frontendUrl)) env.putIfAbsent("FRONTEND_URL", frontendUrl);
        return env;
    }

    // =========================================================
    // GITHUB REPO & DOCKERFILE FALLBACK
    // =========================================================

    private Map<String, String> resolveGitHubRepository(String githubToken, Project project) {
        String owner = null;
        String repo = null;
        Matcher matcher = project.getGithubUrl() == null
                ? null
                : GITHUB_REPO_URL.matcher(project.getGithubUrl().trim());
        if (matcher != null && matcher.find()) {
            owner = matcher.group(1);
            repo = matcher.group(2);
        }

        if (!hasText(owner) || !hasText(repo)) {
            @SuppressWarnings("unchecked")
            Map<String, Object> user = githubClient.get()
                    .uri("/user")
                    .header("Authorization", "Bearer " + githubToken)
                    .retrieve()
                    .body(Map.class);
            owner = getText(user, "login");
            repo = createSlug(project.getName());
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> repository = githubClient.get()
                .uri("/repos/{owner}/{repo}", owner, repo)
                .header("Authorization", "Bearer " + githubToken)
                .retrieve()
                .body(Map.class);
        if (repository == null) {
            throw new IllegalStateException("GitHub repository was not found: " + owner + "/" + repo);
        }

        String defaultBranch = getText(repository, "default_branch");
        Map<String, String> result = new LinkedHashMap<>();
        result.put("owner", owner);
        result.put("name", getText(repository, "name"));
        result.put("defaultBranch", hasText(defaultBranch) ? defaultBranch : "main");
        return result;
    }

    private void ensureDockerfileInGitHub(
            String githubToken,
            String owner,
            String repo,
            String branch,
            Long projectId,
            String rootDir,
            String javaVersion) {

        String relativePath = hasText(rootDir) ? rootDir + "/Dockerfile" : "Dockerfile";
        try {
            githubClient.get()
                    .uri("/repos/{owner}/{repo}/contents/{path}?ref={ref}", owner, repo, relativePath, branch)
                    .header("Authorization", "Bearer " + githubToken)
                    .retrieve()
                    .toBodilessEntity();
            return; // Dockerfile already pushed on GitHub
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() != 404) {
                throw ex;
            }
        }

        String dockerfile = buildSpringDockerfile(javaVersion);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", "chore: add Dockerfile for Render deployment");
        body.put("content", Base64.getEncoder().encodeToString(dockerfile.getBytes(StandardCharsets.UTF_8)));
        body.put("branch", branch);

        githubClient.put()
                .uri("/repos/{owner}/{repo}/contents/{path}", owner, repo, relativePath)
                .header("Authorization", "Bearer " + githubToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();

        if (generatedFileRepository.findByProjectIdAndFilePath(projectId, relativePath).isEmpty()) {
            GeneratedFile saved = new GeneratedFile();
            saved.setProjectId(projectId);
            saved.setFilePath(relativePath);
            saved.setFileType("dockerfile");
            saved.setFileContent(dockerfile);
            generatedFileRepository.save(saved);
        }
    }

    private String buildSpringDockerfile(String javaVersion) {
        String version = "17".equals(javaVersion) ? "17" : "21";
        return """
                FROM maven:3.9-eclipse-temurin-%s AS build
                WORKDIR /app
                COPY pom.xml .
                RUN mvn -B -ntp dependency:go-offline || true
                COPY src ./src
                RUN mvn -B -ntp clean package -DskipTests

                FROM eclipse-temurin:%s-jre
                WORKDIR /app
                RUN groupadd -r appgroup && useradd -r -g appgroup appuser
                COPY --from=build --chown=appuser:appgroup /app/target/*.jar app.jar
                USER appuser
                ENV PORT=8080
                EXPOSE 8080
                ENTRYPOINT ["sh", "-c", "exec java -XX:+UseSerialGC -XX:MaxRAMPercentage=45.0 -XX:MaxMetaspaceSize=128m -XX:ReservedCodeCacheSize=64m -XX:+ExitOnOutOfMemoryError -jar /app/app.jar --server.port=${PORT:-8080}"]
                """.formatted(version, version);
    }

    // =========================================================
    // DETECTION & NORMALIZATION HELPERS
    // =========================================================

    private BackendSpec detectBackendSpec(List<GeneratedFile> files) {
        Map<String, String> byPath = new HashMap<>();
        for (GeneratedFile file : files) {
            if (file.getFilePath() == null) continue;
            byPath.put(file.getFilePath().replace("\\", "/").trim(),
                    file.getFileContent() == null ? "" : file.getFileContent());
        }

        for (String root : List.of("backend", "server", "api", "")) {
            String prefix = root.isEmpty() ? "" : root + "/";
            boolean hasDocker = byPath.containsKey(prefix + "Dockerfile");

            if (byPath.containsKey(prefix + "pom.xml")) {
                String pom = byPath.get(prefix + "pom.xml");
                String javaVersion = pom.contains(">17<") ? "17" : "21";
                return new BackendSpec(root, "docker", null, null, hasDocker, javaVersion);
            }
            if (!root.isEmpty() && byPath.containsKey(prefix + "package.json")) {
                return new BackendSpec(root, hasDocker ? "docker" : "node",
                        "npm install", "npm start", hasDocker, null);
            }
            if (byPath.containsKey(prefix + "requirements.txt")) {
                String reqs = byPath.get(prefix + "requirements.txt").toLowerCase();
                String start = reqs.contains("uvicorn") || reqs.contains("fastapi")
                        ? "uvicorn main:app --host 0.0.0.0 --port $PORT"
                        : "gunicorn app:app --bind 0.0.0.0:$PORT";
                return new BackendSpec(root, hasDocker ? "docker" : "python",
                        "pip install -r requirements.txt", start, hasDocker, null);
            }
        }
        return null;
    }

    private String mapRenderStatus(String rawStatus) {
        if (!hasText(rawStatus)) return ProjectStatus.RENDER_DEPLOYING;
        return switch (rawStatus.trim().toLowerCase()) {
            case "live" -> ProjectStatus.RENDER_DEPLOYED;
            case "build_failed", "pre_deploy_failed", "update_failed",
                 "canceled", "cancelled", "deactivated" -> ProjectStatus.RENDER_FAILED;
            default -> ProjectStatus.RENDER_DEPLOYING;
        };
    }

    private String resolveServiceName(Project project, RenderDeployRequest request) {
        if (request != null && hasText(request.getServiceName())) {
            return createSlug(request.getServiceName()) + "-api";
        }
        if (hasText(project.getRenderServiceName())) {
            return project.getRenderServiceName();
        }
        return createSlug(project.getName()) + "-api";
    }

    private String createSlug(String value) {
        String slug = (value == null ? "" : value)
                .toLowerCase()
                .replaceAll("[^a-z0-9-]+", "-")
                .replaceAll("-+", "-")
                .replaceAll("^-|-$", "");
        if (slug.isBlank()) slug = "code-architect";
        return slug.length() > 60 ? slug.substring(0, 60) : slug;
    }

    private String extractServiceUrl(Map<?, ?> svc) {
        if (svc == null) return null;
        if (svc.get("serviceDetails") instanceof Map<?, ?> details) {
            return getText(details, "url");
        }
        return null;
    }

    private String extractLabel(Object labelsObj, String targetName) {
        if (!(labelsObj instanceof List<?> labels)) return null;
        for (Object item : labels) {
            if (item instanceof Map<?, ?> label && targetName.equals(getText(label, "name"))) {
                return getText(label, "value");
            }
        }
        return null;
    }

    private void markRenderFailed(Long projectId, Long userId, String message) {
        projectRepository.updateRenderState(
                projectId, ProjectStatus.RENDER_FAILED,
                null, null, null, null, null, null, null, message);
    }

    private Project getOwnedProject(Long projectId, Long userId) {
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
    }

    private String extractErrorMessage(Exception ex) {
        if (ex instanceof RestClientResponseException rce) {
            int code = rce.getStatusCode().value();
            String body = rce.getResponseBodyAsString();
            if (code == 401 || code == 403) {
                return "Invalid Render API key or unauthorized GitHub access.";
            }
            if ((code == 404 || code == 422) && body != null && body.toLowerCase().contains("repo")) {
                return "Render could not access the GitHub repo. Connect GitHub in your Render dashboard and grant repo access.";
            }
            if (code == 429) {
                return "Render API rate limit reached. Try again in a moment.";
            }
            return rce.getStatusCode() + " - " + body;
        }
        return hasText(ex.getMessage()) ? ex.getMessage() : "Unknown Render error.";
    }

    private String getText(Map<?, ?> map, String key) {
        if (map == null) return null;
        Object value = map.get(key);
        return value == null ? null : String.valueOf(value);
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private record BackendSpec(
            String rootDir,
            String runtime,
            String buildCommand,
            String startCommand,
            boolean hasDockerfile,
            String javaVersion
    ) {}
}