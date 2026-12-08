package com.example.Code.Architect.service;

import com.example.Code.Architect.constants.ProjectStatus;
import com.example.Code.Architect.dto.response.ProjectResponseDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.util.FilePathValidator;
import tools.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Imports the text files of an existing GitHub repository as a new Code Architect project. */
@Service
public class GitHubImportService {

    private static final Pattern REPO = Pattern.compile(
            "^(?:https?://github\\.com/)?([A-Za-z0-9-]{1,39})/([A-Za-z0-9_.-]{1,100}?)(?:\\.git)?/?$");
    private static final Pattern BRANCH = Pattern.compile("^[A-Za-z0-9._/-]{1,200}$");

    private static final int MAX_FILES = 400;
    private static final int MAX_FILE_BYTES = 200_000;
    private static final long MAX_TOTAL_BYTES = 5_000_000;

    private static final Set<String> SKIP_DIRS = Set.of(
            "node_modules", ".git", "dist", "build", "target", ".next", "out", "coverage",
            "vendor", ".venv", "venv", "__pycache__", ".idea", ".gradle");
    private static final Set<String> BINARY_EXT = Set.of(
            "png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "svgz", "pdf", "zip", "gz", "tar", "jar",
            "war", "class", "exe", "dll", "so", "dylib", "woff", "woff2", "ttf", "otf", "eot", "mp3",
            "mp4", "mov", "avi", "webm", "wasm", "bin", "lock");

    private final ProjectRepository projectRepository;
    private final GeneratedFileRepository fileRepository;
    private final CurrentUserProvider currentUserProvider;
    private final UserCredentialsService credentialsService;

    public GitHubImportService(
            ProjectRepository projectRepository,
            GeneratedFileRepository fileRepository,
            CurrentUserProvider currentUserProvider,
            UserCredentialsService credentialsService) {
        this.projectRepository = projectRepository;
        this.fileRepository = fileRepository;
        this.currentUserProvider = currentUserProvider;
        this.credentialsService = credentialsService;
    }

    @Transactional
    public ProjectResponseDTO importRepository(String repository, String requestedBranch) {
        Matcher match = REPO.matcher(repository == null ? "" : repository.trim());
        if (!match.matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Enter a GitHub repository as owner/name or https://github.com/owner/name.");
        }
        String owner = match.group(1);
        String name = match.group(2);

        Long userId = currentUserProvider.getCurrentUserId();
        String token = null;
        try {
            token = credentialsService.getGithubToken(userId);
        } catch (RuntimeException ignored) {
            // No token: public repositories can still be imported (lower GitHub rate limit).
        }
        RestClient github = client(token);

        try {
            JsonNode repo = github.get().uri("/repos/{o}/{r}", owner, name).retrieve().body(JsonNode.class);
            String branch = requestedBranch == null || requestedBranch.isBlank()
                    ? repo.path("default_branch").asText("main")
                    : requestedBranch.trim();
            if (!BRANCH.matcher(branch).matches() || branch.contains("..")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid branch name.");
            }

            JsonNode tree = github.get()
                    .uri("/repos/{o}/{r}/git/trees/{b}?recursive=1", owner, name, branch)
                    .retrieve().body(JsonNode.class);

            List<JsonNode> blobs = new ArrayList<>();
            for (JsonNode entry : tree.path("tree")) {
                if ("blob".equals(entry.path("type").asText()) && importable(entry)) blobs.add(entry);
                if (blobs.size() >= MAX_FILES) break;
            }
            if (blobs.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "No importable text files were found on branch " + branch + ".");
            }

            Project project = new Project(userId, repo.path("name").asText(name),
                    repo.path("description").asText("Imported from github.com/" + owner + "/" + name));
            project.setStatus(ProjectStatus.GENERATED);
            project.setGenerationStage("COMPLETED");
            project.setGenerationProgress(100);
            project = projectRepository.save(project);

            long total = 0;
            int saved = 0;
            for (JsonNode entry : blobs) {
                if (total >= MAX_TOTAL_BYTES) break;
                JsonNode blob = github.get()
                        .uri("/repos/{o}/{r}/git/blobs/{sha}", owner, name, entry.path("sha").asText())
                        .retrieve().body(JsonNode.class);
                byte[] bytes = Base64.getMimeDecoder().decode(blob.path("content").asText(""));
                String content = new String(bytes, StandardCharsets.UTF_8);
                if (content.indexOf('\0') >= 0) continue; // binary despite its extension

                String path;
                try {
                    path = FilePathValidator.validateAndNormalize(entry.path("path").asText());
                } catch (IllegalArgumentException ex) {
                    continue;
                }
                fileRepository.save(new GeneratedFile(project.getId(), path, extension(path), content));
                total += bytes.length;
                saved++;
            }

            project.setTotalFiles(saved);
            project.setGeneratedFiles(saved);
            project = projectRepository.save(project);
            return ProjectResponseDTO.fromEntity(project);

        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 404) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Repository or branch not found. Private repositories need a GitHub token with repo access in Account Settings.");
            }
            if (status == 403 || status == 429) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "GitHub rate limit reached. Add a GitHub token in Account Settings or try again later.");
            }
            throw new IllegalStateException("GitHub import failed (" + status + ").", ex);
        }
    }

    private static boolean importable(JsonNode entry) {
        String path = entry.path("path").asText("");
        if (entry.path("size").asLong(0) > MAX_FILE_BYTES) return false;
        for (String segment : path.split("/")) {
            if (SKIP_DIRS.contains(segment)) return false;
        }
        return !BINARY_EXT.contains(extension(path));
    }

    private static String extension(String path) {
        String file = path.substring(path.lastIndexOf('/') + 1);
        int dot = file.lastIndexOf('.');
        return dot > 0 ? file.substring(dot + 1).toLowerCase(Locale.ROOT) : "text";
    }

    private static RestClient client(String token) {
        RestClient.Builder builder = RestClient.builder()
                .baseUrl("https://api.github.com")
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28");
        if (token != null && !token.isBlank()) builder.defaultHeader("Authorization", "Bearer " + token);
        return builder.build();
    }
}
