
package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.dto.request.GitHubBranchRequest;
import com.example.Code.Architect.dto.request.GitHubDefaultBranchRequest;
import com.example.Code.Architect.dto.response.GitHubBranchResponse;
import com.example.Code.Architect.dto.response.GitHubCommitResponse;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.GitHubRepositoryManagementService;
import com.example.Code.Architect.service.UserCredentialsService;

import tools.jackson.databind.JsonNode;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class GitHubRepositoryManagementServiceImpl
        implements GitHubRepositoryManagementService {

    private static final String GITHUB_API =
            "https://api.github.com";

    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;
    private final UserCredentialsService credentialsService;

    public GitHubRepositoryManagementServiceImpl(
            ProjectRepository projectRepository,
            CurrentUserProvider currentUserProvider,
            UserCredentialsService credentialsService) {

        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
        this.credentialsService = credentialsService;
    }

    // =========================================
    // COMMIT HISTORY
    // =========================================

    @Override
    public List<GitHubCommitResponse> getCommitHistory(
            Long projectId) {

        RepositoryInfo repository = getRepository(projectId);

        JsonNode response = get(
                repository.token(),
                repository.apiPath() + "/commits?per_page=20"
        );

        if (!response.isArray()) {
            return List.of();
        }

        return java.util.stream.StreamSupport.stream(
                response.spliterator(), false)
                .map(commit -> {

                    JsonNode commitData =
                            commit.path("commit");

                    JsonNode author =
                            commitData.path("author");

                    return new GitHubCommitResponse(
                            commit.path("sha").asText(""),
                            commitData.path("message").asText(""),
                            author.path("name").asText("Unknown"),
                            author.path("date").asText(""),
                            commit.path("html_url").asText("")
                    );
                })
                .toList();
    }

    // =========================================
    // GET BRANCHES
    // =========================================

    @Override
    public List<GitHubBranchResponse> getBranches(
            Long projectId) {

        RepositoryInfo repository = getRepository(projectId);

        // Get repository details to identify default branch.
        JsonNode repositoryDetails = get(
                repository.token(),
                repository.apiPath()
        );

        String defaultBranch = repositoryDetails
                .path("default_branch")
                .asText("");

        // Get all repository branches.
        JsonNode response = get(
                repository.token(),
                repository.apiPath() + "/branches?per_page=100"
        );

        if (!response.isArray()) {
            return List.of();
        }

        return java.util.stream.StreamSupport.stream(
                response.spliterator(), false)
                .map(branch -> {

                    String name =
                            branch.path("name").asText("");

                    return new GitHubBranchResponse(
                            name,
                            branch.path("commit")
                                    .path("sha")
                                    .asText(""),
                            branch.path("protected")
                                    .asBoolean(false),
                            name.equals(defaultBranch)
                    );
                })
                .toList();
    }

    // =========================================
    // CREATE BRANCH
    // =========================================

    @Override
    public GitHubBranchResponse createBranch(
            Long projectId,
            GitHubBranchRequest request) {

        RepositoryInfo repository = getRepository(projectId);

        String branchName = validateBranchName(
                request.branchName()
        );

        String sourceBranch = validateBranchName(
                request.sourceBranch()
        );

        // Get source branch SHA from the branch list.
        JsonNode branches = get(
                repository.token(),
                repository.apiPath() + "/branches?per_page=100"
        );

        JsonNode source = null;

        if (branches.isArray()) {
            for (JsonNode branch : branches) {
                if (sourceBranch.equals(
                        branch.path("name").asText())) {

                    source = branch;
                    break;
                }
            }
        }

        if (source == null) {
            throw new IllegalArgumentException(
                    "Source branch not found: " + sourceBranch
            );
        }

        String sourceSha = source
                .path("commit")
                .path("sha")
                .asText();

        if (sourceSha.isBlank()) {
            throw new IllegalStateException(
                    "Unable to retrieve source branch commit"
            );
        }

        Map<String, Object> body = new HashMap<>();

        body.put("ref", "refs/heads/" + branchName);
        body.put("sha", sourceSha);

        JsonNode created = post(
                repository.token(),
                repository.apiPath() + "/git/refs",
                body
        );

        return new GitHubBranchResponse(
                branchName,
                created.path("object").path("sha").asText(sourceSha),
                false,
                false
        );
    }

    // =========================================
    // UPDATE DEFAULT BRANCH
    // =========================================

    @Override
    public void updateDefaultBranch(
            Long projectId,
            GitHubDefaultBranchRequest request) {

        RepositoryInfo repository = getRepository(projectId);

        String branchName = validateBranchName(
                request.branchName()
        );

        /*
         * IMPORTANT:
         * Do not request /branches/{branchName}.
         *
         * Branch names containing "/" can cause URL
         * encoding problems.
         *
         * Instead, retrieve the branch list and compare
         * the exact branch name.
         */

        JsonNode branches = get(
                repository.token(),
                repository.apiPath() + "/branches?per_page=100"
        );

        boolean branchExists = false;

        if (branches.isArray()) {
            for (JsonNode branch : branches) {

                String existingName =
                        branch.path("name").asText("");

                if (existingName.equals(branchName)) {
                    branchExists = true;
                    break;
                }
            }
        }

        if (!branchExists) {
            throw new IllegalArgumentException(
                    "Branch not found: " + branchName
            );
        }

        // Update default branch using GitHub repository API.
        Map<String, Object> body = new HashMap<>();

        body.put("default_branch", branchName);

        patch(
                repository.token(),
                repository.apiPath(),
                body
        );
    }

    // =========================================
    // PROJECT AND REPOSITORY VALIDATION
    // =========================================

    private RepositoryInfo getRepository(Long projectId) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findByIdAndUserId(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found"
                        )
                );

        String githubUrl = project.getGithubUrl();

        if (githubUrl == null || githubUrl.isBlank()) {
            throw new IllegalStateException(
                    "This project is not linked to a GitHub repository"
            );
        }

        String normalizedUrl = githubUrl
                .replace("https://github.com/", "")
                .replace("http://github.com/", "")
                .replaceAll("/+$", "");

        String[] parts = normalizedUrl.split("/");

        if (parts.length != 2 ||
                githubUrl.contains("?") ||
                githubUrl.contains("#")) {

            throw new IllegalStateException(
                    "Invalid GitHub repository URL"
            );
        }

        String owner = parts[0];
        String repo = parts[1];

        if (!owner.matches("[A-Za-z0-9-]+") ||
                !repo.matches("[A-Za-z0-9._-]+")) {

            throw new IllegalStateException(
                    "Invalid GitHub repository URL"
            );
        }

        String token = credentialsService.getGithubToken(userId);

        if (token == null || token.isBlank()) {
            throw new IllegalStateException(
                    "GitHub token not found. Please reconnect GitHub."
            );
        }

        return new RepositoryInfo(
                token,
                "/repos/" + owner + "/" + repo
        );
    }

    // =========================================
    // BRANCH NAME VALIDATION
    // =========================================

    private String validateBranchName(String branchName) {

        if (branchName == null || branchName.isBlank()) {
            throw new IllegalArgumentException(
                    "Branch name cannot be empty"
            );
        }

        String value = branchName.trim();

        if (value.length() > 200 ||
                value.startsWith("/") ||
                value.endsWith("/") ||
                value.contains("..") ||
                value.contains("//") ||
                value.contains(" ") ||
                value.contains("~") ||
                value.contains("^") ||
                value.contains(":") ||
                value.contains("?") ||
                value.contains("*") ||
                value.contains("[") ||
                value.contains("\\") ||
                value.endsWith(".") ||
                value.endsWith(".lock") ||
                value.equals("@")) {

            throw new IllegalArgumentException(
                    "Invalid Git branch name"
            );
        }

        return value;
    }

    // =========================================
    // GITHUB REST CLIENT
    // =========================================

    private RestClient client(String token) {

        return RestClient.builder()
                .baseUrl(GITHUB_API)
                .defaultHeader(
                        HttpHeaders.AUTHORIZATION,
                        "Bearer " + token
                )
                .defaultHeader(
                        HttpHeaders.ACCEPT,
                        "application/vnd.github+json"
                )
                .defaultHeader(
                        "X-GitHub-Api-Version",
                        "2022-11-28"
                )
                .defaultHeader(
                        HttpHeaders.CONTENT_TYPE,
                        MediaType.APPLICATION_JSON_VALUE
                )
                .build();
    }

    private JsonNode get(String token, String path) {

        try {
            return client(token)
                    .get()
                    .uri(path)
                    .retrieve()
                    .body(JsonNode.class);

        } catch (RestClientResponseException e) {
            throw githubError(e);
        }
    }

    private JsonNode post(
            String token,
            String path,
            Object body) {

        try {
            return client(token)
                    .post()
                    .uri(path)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);

        } catch (RestClientResponseException e) {
            throw githubError(e);
        }
    }

    private void patch(
            String token,
            String path,
            Object body) {

        try {
            client(token)
                    .method(HttpMethod.PATCH)
                    .uri(path)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();

        } catch (RestClientResponseException e) {
            throw githubError(e);
        }
    }

    private IllegalStateException githubError(
            RestClientResponseException e) {

        return new IllegalStateException(
                "GitHub API error: "
                        + e.getStatusCode()
                        + " - "
                        + e.getResponseBodyAsString(),
                e
        );
    }

    private record RepositoryInfo(
            String token,
            String apiPath
    ) {
    }
}
