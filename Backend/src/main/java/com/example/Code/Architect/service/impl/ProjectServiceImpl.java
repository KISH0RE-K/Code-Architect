
package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.constants.ProjectStatus;
import com.example.Code.Architect.dto.request.ProjectConfigRequestDTO;
import com.example.Code.Architect.dto.request.ProjectRequestDTO;
import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.example.Code.Architect.dto.response.GenerationProgressDTO;
import com.example.Code.Architect.dto.response.GenerationResponseDTO;
import com.example.Code.Architect.dto.response.ProjectConfigResponseDTO;
import com.example.Code.Architect.dto.response.ProjectResponseDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectConfigRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.repository.TestRunRepository;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.GeminiCodeService;
import com.example.Code.Architect.service.NotificationService;
import com.example.Code.Architect.service.ProjectService;
import com.example.Code.Architect.util.FilePathValidator;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class ProjectServiceImpl implements ProjectService {

    private static final Logger log =
            LoggerFactory.getLogger(ProjectServiceImpl.class);

    private static final int TRASH_RETENTION_DAYS = 30;

    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;
    private final ProjectConfigRepository projectConfigRepository;
    private final GeneratedFileRepository generatedFileRepository;
    private final GeminiCodeService geminiCodeService;
    private final TransactionTemplate transactionTemplate;
    private final TestRunRepository testRunRepository;
    private final NotificationService notificationService;

    private final UserRepository userRepository;
    public ProjectServiceImpl(
            ProjectRepository projectRepository,
            CurrentUserProvider currentUserProvider,
            ProjectConfigRepository projectConfigRepository,
            GeneratedFileRepository generatedFileRepository,
            GeminiCodeService geminiCodeService,
            TestRunRepository testRunRepository,
            NotificationService notificationService,
            TransactionTemplate transactionTemplate,
            UserRepository userRepository) {
        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
        this.projectConfigRepository = projectConfigRepository;
        this.generatedFileRepository = generatedFileRepository;
        this.geminiCodeService = geminiCodeService;
        this.testRunRepository = testRunRepository;
        this.notificationService = notificationService;
        this.transactionTemplate = transactionTemplate;
        this.userRepository = userRepository;
    }

    // =========================================================
    // CREATE PROJECT
    // =========================================================

    @Override
    public ProjectResponseDTO createProject(ProjectRequestDTO request) {

        Long userId = currentUserProvider.getCurrentUserId();

        String name = normalizeName(request.getName());
        ensureUniqueName(userId, name, null);

        Project project = new Project(
                userId,
                name,
                request.getDescription()
        );

        Project saved = projectRepository.save(project);

        logNotificationSafely(
                saved.getId(),
                "Project created",
                "Project '" + saved.getName()
                        + "' was created successfully."
        );

        return ProjectResponseDTO.fromEntity(saved);
    }

    // =========================================================
    // GET ALL PROJECTS
    // =========================================================

    @Override
    public List<ProjectResponseDTO> getAllProjects() {

        Long userId = currentUserProvider.getCurrentUserId();

        java.util.Set<Long> pinnedIds = new java.util.HashSet<>(projectRepository.findPinnedProjectIds(userId));
        java.util.Map<Long, Long> collaboratorCounts = new java.util.HashMap<>();
        for (Object[] row : projectRepository.countMembersOfOwnedProjects(userId)) {
            collaboratorCounts.put((Long) row[0], (Long) row[1]);
        }

        List<ProjectResponseDTO> result = new java.util.ArrayList<>();
        for (Project owned : projectRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
            ProjectResponseDTO dto = ProjectResponseDTO.fromEntity(owned);
            dto.setPinned(pinnedIds.contains(owned.getId()));
            dto.setCollaboratorCount(
                    collaboratorCounts.getOrDefault(owned.getId(), 0L).intValue()
            );
            result.add(dto);
        }

        // Projects other people shared with this user, tagged with the member role.
        java.util.Map<Long, String> roles = new java.util.HashMap<>();
        for (Object[] row : projectRepository.findMemberRoles(userId)) {
            roles.put((Long) row[0], (String) row[1]);
        }
        List<Project> sharedProjects = projectRepository.findSharedWith(userId);
        java.util.Map<Long, User> owners = new java.util.HashMap<>();
        userRepository.findAllById(
                sharedProjects.stream().map(Project::getUserId).distinct().toList()
        ).forEach(owner -> owners.put(owner.getId(), owner));

        for (Project shared : sharedProjects) {
            ProjectResponseDTO dto = ProjectResponseDTO.fromEntity(shared);
            dto.setPinned(pinnedIds.contains(shared.getId()));
            dto.setRole(roles.getOrDefault(shared.getId(), "VIEWER"));
            applyOwner(dto, owners.get(shared.getUserId()));
            result.add(dto);
        }
        return result;
    }

    // ----- Unique project name helpers -----

    private static String normalizeName(String name) {
        String value = name == null ? "" : name.trim().replaceAll("\\s+", " ");
        if (value.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Project name is required.");
        }
        return value;
    }

    private boolean nameExists(Long userId, String name, Long excludeId) {
        return projectRepository.countVisibleByName(
                userId, name, excludeId == null ? -1L : excludeId) > 0;
    }

    private void ensureUniqueName(Long userId, String name, Long excludeId) {
        if (nameExists(userId, name, excludeId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Project name already exists. Please choose a unique name.");
        }
    }

    private String uniqueCopyName(Long userId, String originalName) {
        String base = "Copy of " + originalName;
        String candidate = base;
        int counter = 2;
        while (nameExists(userId, candidate, null)) {
            candidate = base + " (" + counter++ + ")";
        }
        return candidate;
    }

    @Override
    public boolean isNameAvailable(String name, Long excludeId) {
        String value = name == null ? "" : name.trim().replaceAll("\\s+", " ");
        if (value.isEmpty()) return false;
        return !nameExists(currentUserProvider.getCurrentUserId(), value, excludeId);
    }

    private static void applyOwner(ProjectResponseDTO dto, User owner) {
        if (owner == null) return;
        dto.setOwnerName(owner.getName());
        dto.setOwnerEmail(owner.getEmail());
    }

    // =========================================================
    // GET PROJECT BY ID
    // =========================================================

    @Override
    public ProjectResponseDTO getProjectById(Long id) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findReadableById(id, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + id
                        )
                );

        ProjectResponseDTO dto = ProjectResponseDTO.fromEntity(project);
        if (!userId.equals(project.getUserId())) {
            for (Object[] row : projectRepository.findMemberRoles(userId)) {
                if (id.equals(row[0])) dto.setRole((String) row[1]);
            }
            applyOwner(dto, userRepository.findById(project.getUserId()).orElse(null));
        } else {
            dto.setCollaboratorCount((int) projectRepository.countMembers(id));
        }
        return dto;
    }

    // =========================================================
    // DUPLICATE PROJECT
    // =========================================================

    @Override
    @Transactional
    public ProjectResponseDTO duplicateProject(Long id) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project original = projectRepository
                .findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Project not found with id: " + id));

        Project duplicate = new Project(
                userId,
                uniqueCopyName(userId, original.getName()),
                original.getDescription()
        );

        duplicate.setStatus(original.getStatus());
        duplicate.setGenerationProgress(original.getGenerationProgress());
        duplicate.setGenerationStage(original.getGenerationStage());
        duplicate.setTotalFiles(original.getTotalFiles());
        duplicate.setGeneratedFiles(original.getGeneratedFiles());
        duplicate.setGenerationMessage(original.getGenerationMessage());

        Project savedDuplicate = projectRepository.save(duplicate);

        projectConfigRepository.findByProjectId(id).ifPresent(config -> {
            ProjectConfig copiedConfig = new ProjectConfig(
                    savedDuplicate.getId(),
                    config.getProjectType(),
                    config.getArchitecture(),
                    config.getBackendFramework(),
                    config.getFrontendFramework(),
                    config.getDatabaseType()
            );
            projectConfigRepository.save(copiedConfig);
        });

        List<GeneratedFile> originalFiles =
                generatedFileRepository.findByProjectId(id);

        if (!originalFiles.isEmpty()) {
            List<GeneratedFile> copiedFiles = originalFiles.stream()
                    .map(file -> new GeneratedFile(
                            savedDuplicate.getId(),
                            file.getFilePath(),
                            file.getFileType(),
                            file.getFileContent()
                    ))
                    .toList();

            generatedFileRepository.saveAll(copiedFiles);
        }

        logNotificationSafely(
                savedDuplicate.getId(),
                "Project duplicated",
                "Project '" + original.getName()
                        + "' was duplicated successfully."
        );

        return ProjectResponseDTO.fromEntity(savedDuplicate);
    }

    // =========================================================
    // UPDATE PROJECT
    // =========================================================

    @Override
    @Transactional
    public ProjectResponseDTO updateProject(
            Long id,
            ProjectRequestDTO request) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findByIdAndUserId(id, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + id
                        )
                );

        String name = normalizeName(request.getName());
        ensureUniqueName(userId, name, id);

        project.setName(name);
        project.setDescription(request.getDescription());

        Project updated = projectRepository.save(project);

        logNotificationSafely(
                updated.getId(),
                "Project updated",
                "Project '" + updated.getName()
                        + "' was updated successfully."
        );

        return ProjectResponseDTO.fromEntity(updated);
    }

    // =========================================================
    // DELETE PROJECT
    // =========================================================

        @Override
    @Transactional
    public void deleteProject(Long id) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findByIdAndUserId(id, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + id
                        )
                );

        project.setDeletedAt(Instant.now());
        projectRepository.save(project);

        logNotificationSafely(
                null,
                "Project moved to trash",
                "Project '" + project.getName() + "' was moved to trash. "
                        + "You can restore it within " + TRASH_RETENTION_DAYS + " days."
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProjectResponseDTO> getTrash() {
        Long userId = currentUserProvider.getCurrentUserId();
        Instant now = Instant.now();
        return projectRepository.findTrash(userId).stream().map(project -> {
            ProjectResponseDTO dto = ProjectResponseDTO.fromEntity(project);
            long elapsed = Duration.between(project.getDeletedAt(), now).toDays();
            dto.setDaysLeft((int) Math.max(0, TRASH_RETENTION_DAYS - elapsed));
            return dto;
        }).toList();
    }

    @Override
    @Transactional
    public ProjectResponseDTO restoreProject(Long id) {
        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findTrashedByIdAndUserId(id, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Project not found in trash: " + id));

        String name = project.getName();
        if (nameExists(userId, name, id)) {
            String base = name + " (restored)";
            String candidate = base;
            int counter = 2;
            while (nameExists(userId, candidate, id)) {
                candidate = base + " (" + counter++ + ")";
            }
            project.setName(candidate);
        }

        project.setDeletedAt(null);
        Project saved = projectRepository.save(project);

        logNotificationSafely(saved.getId(), "Project restored",
                "Project '" + saved.getName() + "' was restored from trash.");

        return ProjectResponseDTO.fromEntity(saved);
    }

    @Override
    @Transactional
    public void permanentlyDeleteProject(Long id) {
        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findTrashedByIdAndUserId(id, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Project not found in trash: " + id));

        purgeProject(project);

        logNotificationSafely(null, "Project deleted",
                "Project '" + project.getName() + "' was permanently deleted.");
    }

    @Override
    @Transactional
    public int purgeExpiredTrash() {
        Instant cutoff = Instant.now().minus(Duration.ofDays(TRASH_RETENTION_DAYS));
        List<Project> expired = projectRepository.findTrashedBefore(cutoff);
        expired.forEach(this::purgeProject);
        return expired.size();
    }

    private void purgeProject(Project project) {
        Long id = project.getId();

        testRunRepository.deleteByProjectId(id);
        projectRepository.deleteMembersOfProject(id);
        projectRepository.deletePinsOfProject(id);
        projectRepository.deleteEnvVarsOfProject(id);
        projectRepository.deleteVersionsOfProject(id);
        generatedFileRepository.deleteByProjectId(id);
        projectConfigRepository.deleteByProjectId(id);

        projectRepository.delete(project);

        try {
            notificationService.deleteForProject(id);
        } catch (Exception e) {
            log.warn("Could not remove notifications for project {}: {}", id, e.getMessage());
        }
    }
    // =========================================================
    // SAVE PROJECT CONFIGURATION
    // =========================================================

    @Override
    @Transactional
    public ProjectConfigResponseDTO saveConfig(
            Long projectId,
            ProjectConfigRequestDTO request) {

        Long userId = currentUserProvider.getCurrentUserId();

        projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        ProjectConfig config = projectConfigRepository
                .findByProjectId(projectId)
                .orElse(new ProjectConfig());

        config.setProjectId(projectId);

        if (request.getProjectType() != null) {
            config.setProjectType(request.getProjectType());
        }

        if (request.getArchitecture() != null) {
            config.setArchitecture(request.getArchitecture());
        }

        if (request.getBackendFramework() != null) {
            config.setBackendFramework(request.getBackendFramework());
        }

        if (request.getFrontendFramework() != null) {
            config.setFrontendFramework(request.getFrontendFramework());
        }

        if (request.getDatabaseType() != null) {
            config.setDatabaseType(request.getDatabaseType());
        }

        ProjectConfig saved = projectConfigRepository.save(config);

        logNotificationSafely(
                projectId,
                "Configuration saved",
                "Project configuration was saved successfully."
        );

        return ProjectConfigResponseDTO.fromEntity(saved);
    }

    // =========================================================
    // GET PROJECT CONFIGURATION
    // =========================================================

    @Override
    public ProjectConfigResponseDTO getConfig(Long projectId) {

        Long userId = currentUserProvider.getCurrentUserId();

        projectRepository.findReadableById(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        ProjectConfig config = projectConfigRepository
                .findByProjectId(projectId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Configuration not found for project: "
                                        + projectId
                        )
                );

        return ProjectConfigResponseDTO.fromEntity(config);
    }

    // =========================================================
    // GENERATE PROJECT CODE
    // =========================================================

    @Override
    public GenerationResponseDTO generateCode(Long projectId) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findByIdAndUserId(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        ProjectConfig config = projectConfigRepository
                .findByProjectId(projectId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Configuration not found for project: "
                                        + projectId
                        )
                );

        // Preserve the last successful files/count while a regeneration runs.
        int previousGeneratedFileCount = generatedFileRepository
                .findByProjectId(projectId).size();

        project.setStatus("GENERATING");
        project.setGenerationProgress(0);
        project.setGenerationStage("ANALYZING_REQUIREMENTS");
        project.setGeneratedFiles(previousGeneratedFileCount);
        project.setGenerationMessage(
                previousGeneratedFileCount > 0
                        ? "Regenerating project. Previous files are preserved until the new version is saved..."
                        : "Analyzing project requirements..."
        );

        projectRepository.save(project);

        logNotificationSafely(
                projectId,
                "Code generation started",
                "AI code generation started for project '"
                        + project.getName() + "'."
        );

        try {

            log.info(
                    "Starting code generation for project {}",
                    projectId
            );

            // STEP 1: Generate project files using Gemini

            List<GeneratedFileDTO> generatedFileDTOs =
                    geminiCodeService.generateCode(
                            project,
                            config,
                            (stage, generatedFiles, totalFiles, message) ->
                                    updateGenerationProgress(
                                            projectId,
                                            stage,
                                            generatedFiles,
                                            totalFiles,
                                            message
                                    )
                    );

            // STEP 2: Validate Gemini response

            if (generatedFileDTOs == null ||
                    generatedFileDTOs.isEmpty()) {

                throw new IllegalStateException(
                        "Gemini did not generate any project files."
                );
            }

            updateGenerationProgress(
                    projectId,
                    "VALIDATING_FILES",
                    0,
                    generatedFileDTOs.size(),
                    "Validating generated files..."
            );

            Set<String> seenPaths = new HashSet<>();

            List<GeneratedFile> filesToSave =
                    new ArrayList<>();

            for (GeneratedFileDTO dto : generatedFileDTOs) {

                if (dto == null) {
                    throw new IllegalStateException(
                            "Gemini returned an invalid file entry."
                    );
                }

                if (dto.getFilePath() == null ||
                        dto.getFilePath().isBlank()) {

                    throw new IllegalStateException(
                            "Gemini returned a file without a file path."
                    );
                }

                if (dto.getFileContent() == null ||
                        dto.getFileContent().isBlank()) {

                    throw new IllegalStateException(
                            "Generated file is empty: "
                                    + dto.getFilePath()
                    );
                }

                String safePath = FilePathValidator
                        .validateAndNormalize(dto.getFilePath());

                if (!seenPaths.add(safePath)) {
                    throw new IllegalArgumentException(
                            "Duplicate file path in generated output: "
                                    + safePath
                    );
                }

                String fileType =
                        dto.getFileType() != null &&
                                !dto.getFileType().isBlank()
                                ? dto.getFileType().trim()
                                : "text";

                filesToSave.add(
                        new GeneratedFile(
                                projectId,
                                safePath,
                                fileType,
                                dto.getFileContent()
                        )
                );
            }

            if (filesToSave.isEmpty()) {
                throw new IllegalStateException(
                        "No valid project files are available to save."
                );
            }

            // STEP 3: Save generated files transactionally

            updateGenerationProgress(
                    projectId,
                    "SAVING_FILES",
                    0,
                    filesToSave.size(),
                    "Saving generated files..."
            );

            List<GenerationResponseDTO.FileSummary> manifest =
                    transactionTemplate.execute(status -> {

                        // Replace source files only after generation and validation succeed.
                        // Keep test execution history when regenerating code.
                        generatedFileRepository.deleteByProjectId(projectId);

                        Project latestProject = projectRepository.findById(projectId)
                                .orElseThrow(() -> new ResourceNotFoundException(
                                        "Project not found with id: " + projectId));

                        List<GeneratedFile> savedFiles =
                                generatedFileRepository.saveAll(filesToSave);

                        List<GenerationResponseDTO.FileSummary> savedManifest =
                                new ArrayList<>();

                        for (GeneratedFile saved : savedFiles) {
                            if (saved.getId() == null) {
                                throw new IllegalStateException(
                                        "Failed to persist generated file: "
                                                + saved.getFilePath()
                                );
                            }

                            savedManifest.add(
                                    new GenerationResponseDTO.FileSummary(
                                            saved.getId(),
                                            saved.getFilePath(),
                                            saved.getFileType()
                                    )
                            );
                        }

                        if (savedManifest.size() != filesToSave.size()) {
                            throw new IllegalStateException(
                                    "Not all generated files were saved."
                            );
                        }

                        latestProject.setStatus(ProjectStatus.GENERATED);
                        latestProject.setGenerationProgress(100);
                        latestProject.setGenerationStage("COMPLETED");
                        latestProject.setGeneratedFiles(savedManifest.size());
                        latestProject.setTotalFiles(savedManifest.size());
                        latestProject.setGenerationMessage(
                                "Project generation completed successfully."
                        );

                        projectRepository.save(latestProject);

                        return savedManifest;
                    });

            // STEP 4: Verify transaction result

            if (manifest == null || manifest.isEmpty()) {
                throw new IllegalStateException(
                        "Project generation transaction returned no files."
                );
            }

            if (manifest.size() != filesToSave.size()) {
                throw new IllegalStateException(
                        "Generated file count does not match saved file count."
                );
            }

            log.info(
                    "Project {} generated successfully with {} files.",
                    projectId,
                    manifest.size()
            );

            // STEP 5: Log success

            logNotificationSafely(
                    projectId,
                    "Code generation completed",
                    manifest.size()
                            + " project files were generated successfully."
            );

            // STEP 6: Return GENERATED status

            return new GenerationResponseDTO(
                    projectId,
                    manifest.size(),
                    ProjectStatus.GENERATED,
                    manifest
            );

        } catch (Exception e) {

            log.error(
                    "Project generation failed for project {}: {}",
                    projectId,
                    e.getMessage(),
                    e
            );

            int filesStillAvailable = generatedFileRepository
                    .findByProjectId(projectId).size();

            // Failed regeneration must leave the previous successful project usable.
            project.setStatus(filesStillAvailable > 0
                    ? ProjectStatus.GENERATED
                    : "FAILED");
            project.setGeneratedFiles(filesStillAvailable);
            project.setGenerationStage("FAILED");

            project.setGenerationMessage(
                    e.getMessage() != null
                            ? e.getMessage()
                            : "Project generation failed."
            );

            projectRepository.save(project);

            logNotificationSafely(
                    projectId,
                    "Code generation failed",
                    e.getMessage() != null
                            ? e.getMessage()
                            : "An unknown error occurred."
            );

            throw new IllegalStateException(
                    "Failed to generate project: " + e.getMessage(),
                    e
            );
        }
    }

    // =========================================================
    // GENERATION PROGRESS
    // =========================================================

    @Override
    @Transactional(readOnly = true)
    public GenerationProgressDTO getGenerationProgress(Long projectId) {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findReadableById(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        String status = project.getStatus();

        boolean completed =
                "GENERATED".equalsIgnoreCase(status)
                        || "PUSHED".equalsIgnoreCase(status)
                        || "DEPLOYED".equalsIgnoreCase(status);

        boolean failed = "FAILED".equalsIgnoreCase(status);

        return new GenerationProgressDTO(
                project.getId(),
                project.getName(),
                status,
                project.getGenerationStage(),
                project.getGenerationProgress(),
                project.getGeneratedFiles(),
                project.getTotalFiles(),
                project.getGenerationMessage(),
                completed,
                failed
        );
    }

    // =========================================================
    // UPDATE GENERATION PROGRESS
    // =========================================================

    private void updateGenerationProgress(
            Long projectId,
            String stage,
            int generatedFiles,
            int totalFiles,
            String message) {

        Project project = projectRepository.findById(projectId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        project.setGenerationStage(stage);
        project.setGeneratedFiles(generatedFiles);
        project.setTotalFiles(totalFiles);
        project.setGenerationMessage(message);

        String normalizedStage = stage == null
                ? ""
                : stage.trim().toUpperCase();

        if ("ANALYZING_REQUIREMENTS".equals(normalizedStage)) {

            project.setGenerationProgress(10);

        } else if ("PREPARING_STRUCTURE".equals(normalizedStage)
                || "PREPARING_PROJECT_STRUCTURE".equals(normalizedStage)) {

            project.setGenerationProgress(25);

        } else if ("GENERATING_SOURCE".equals(normalizedStage)
                || "GENERATING_SOURCE_CODE".equals(normalizedStage)) {

            project.setGenerationProgress(
                    totalFiles > 0
                            ? 30 + (int) (
                                    50.0 * generatedFiles / totalFiles
                            )
                            : 30
            );

        } else if ("VALIDATING_FILES".equals(normalizedStage)
                || "FINAL_VALIDATION".equals(normalizedStage)) {

            project.setGenerationProgress(82);

        } else if ("SAVING_FILES".equals(normalizedStage)) {

            project.setGenerationProgress(85);
        }

        projectRepository.save(project);
    }

    // =========================================================
    // SAFE NOTIFICATION LOGGING
    // =========================================================

    private void logNotificationSafely(
            Long projectId,
            String title,
            String message) {

        try {

            notificationService.log(
                    projectId,
                    title,
                    message
            );

        } catch (Exception e) {

            log.warn(
                    "Could not create notification '{}': {}",
                    title,
                    e.getMessage()
            );
        }
    }
}
