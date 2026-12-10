package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.dto.request.FileCreateRequestDTO;
import com.example.Code.Architect.dto.request.FileUpdateRequestDTO;
import com.example.Code.Architect.dto.response.FileContentDTO;
import com.example.Code.Architect.dto.response.FileSummaryDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.FileVersion;
import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.exception.FileConflictException;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.util.ContentVersion;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.FileVersionRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.WorkspaceFileService;
import com.example.Code.Architect.service.NotificationService;
import com.example.Code.Architect.service.ProjectActivityLogService;
import com.example.Code.Architect.util.FilePathValidator;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.Objects;

@Service
@Transactional
public class WorkspaceFileServiceImpl implements WorkspaceFileService {

    private final ProjectRepository projectRepository;
    private final GeneratedFileRepository generatedFileRepository;
    private final CurrentUserProvider currentUserProvider;
    private final NotificationService notificationService;
    private final FileVersionRepository fileVersionRepository;
    private final ProjectActivityLogService activityLogService;
    private final UserRepository userRepository;

    private static final int MAX_VERSIONS_PER_FILE = 30;

    public WorkspaceFileServiceImpl(
            ProjectRepository projectRepository,
            GeneratedFileRepository generatedFileRepository,
            CurrentUserProvider currentUserProvider,
            NotificationService notificationService,
            FileVersionRepository fileVersionRepository,
            ProjectActivityLogService activityLogService,
            UserRepository userRepository) {

        this.projectRepository = projectRepository;
        this.generatedFileRepository = generatedFileRepository;
        this.currentUserProvider = currentUserProvider;
        this.notificationService = notificationService;
        this.fileVersionRepository = fileVersionRepository;
        this.activityLogService = activityLogService;
        this.userRepository = userRepository;
    }

    // ACCESS CONTROL
    private void verifyProjectOwnership(Long projectId) {
        Long userId = currentUserProvider.getCurrentUserId();
        projectRepository.findReadableById(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
    }

    private void verifyCanWrite(Long projectId) {
        Long userId = currentUserProvider.getCurrentUserId();
        if (projectRepository.findWritableById(projectId, userId).isPresent()) return;
        verifyProjectOwnership(projectId);
        throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.FORBIDDEN,
                "You have view-only access to this project.");
    }

    private GeneratedFile findOwnedFile(Long projectId, Long fileId) {
        verifyProjectOwnership(projectId);
        return findFile(projectId, fileId);
    }

    private GeneratedFile findWritableFile(Long projectId, Long fileId) {
        verifyCanWrite(projectId);
        return findFile(projectId, fileId);
    }

    private GeneratedFile findFile(Long projectId, Long fileId) {
        return generatedFileRepository.findById(fileId)
                .filter(file -> Objects.equals(file.getProjectId(), projectId))
                .orElseThrow(() -> new ResourceNotFoundException("File not found with id: " + fileId));
    }

    // FILE LIST AND CONTENT
    @Override
    public List<FileSummaryDTO> getFilesByProjectId(Long projectId) {
        verifyProjectOwnership(projectId);
        return generatedFileRepository.findByProjectId(projectId)
                .stream().map(FileSummaryDTO::fromEntity).toList();
    }

    @Override
    public FileContentDTO getFileContent(Long projectId, Long fileId) {
        return FileContentDTO.fromEntity(findOwnedFile(projectId, fileId));
    }

    // UPDATE FILE
    @Override
    public FileContentDTO updateFileContent(Long projectId, Long fileId, FileUpdateRequestDTO request) {
        GeneratedFile file = findWritableFile(projectId, fileId);
        assertNotStale(file, request.getExpectedVersion(), request.getContent());
        String oldContent = file.getFileContent();
        String newContent = request.getContent();
        boolean changed = !Objects.equals(oldContent, newContent);
        String reason = resolveUpdateReason(request.getChangeSource());

        if (changed) snapshot(file, reason);

        file.setFileContent(newContent);
        GeneratedFile updated = generatedFileRepository.save(file);

        if (changed) {
            String source = "AI".equalsIgnoreCase(request.getChangeSource()) ? "AI" : "MANUAL";
            activityLogService.record(projectId, updated.getFilePath(), "UPDATE", source,
                    "File updated: " + updated.getFilePath());
            notificationService.log(projectId, "File updated",
                    "Project file '" + updated.getFilePath() + "' was modified.");
        }
        return FileContentDTO.fromEntity(updated);
    }

    // CREATE FILE
    @Override
    public FileContentDTO createFile(Long projectId, FileCreateRequestDTO request) {
        verifyCanWrite(projectId);
        String safePath = FilePathValidator.validateAndNormalize(request.getFilePath());
        if (generatedFileRepository.findByProjectIdAndFilePath(projectId, safePath).isPresent()) {
            throw new IllegalArgumentException("File already exists: " + safePath);
        }

        String fileType = resolveFileType(safePath, request.getFileType());
        String content = request.getContent() != null ? request.getContent() : "";
        GeneratedFile saved = generatedFileRepository.save(
                new GeneratedFile(projectId, safePath, fileType, content));

        snapshot(saved, resolveCreateReason(request.getChangeSource()));
        String source = "AI".equalsIgnoreCase(request.getChangeSource()) ? "AI" : "MANUAL";
        activityLogService.record(projectId, saved.getFilePath(), "CREATE", source,
                "File created: " + saved.getFilePath());
        notificationService.log(projectId, "File created",
                "New project file '" + saved.getFilePath() + "' was created.");
        return FileContentDTO.fromEntity(saved);
    }

    // DELETE FILE
    @Override
    public void deleteFile(Long projectId, Long fileId) {
        GeneratedFile file = findWritableFile(projectId, fileId);
        String filePath = file.getFilePath();
        snapshot(file, "BEFORE_DELETE");
        generatedFileRepository.delete(file);
        activityLogService.record(projectId, filePath, "DELETE", "MANUAL", "File deleted: " + filePath);
        notificationService.log(projectId, "File deleted",
                "Project file '" + filePath + "' was deleted.");
    }

    // VERSION HISTORY
    @Override
    public List<Map<String, Object>> listVersions(Long projectId, Long fileId) {
        findOwnedFile(projectId, fileId);
        List<FileVersion> versions = fileVersionRepository.findByFileIdOrderByCreatedAtDesc(fileId);
        Map<Long, String> names = userNames(versions.stream()
                .map(FileVersion::getAuthorUserId).filter(Objects::nonNull).distinct().toList());
        return versions.stream().map(version -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", version.getId());
            row.put("createdAt", version.getCreatedAt());
            row.put("reason", version.getReason());
            row.put("size", version.getContent() == null ? 0 : version.getContent().length());
            row.put("authorUserId", version.getAuthorUserId());
            row.put("authorName", names.get(version.getAuthorUserId()));
            return row;
        }).toList();
    }

    @Override
    public String getVersionContent(Long projectId, Long fileId, Long versionId) {
        findOwnedFile(projectId, fileId);
        return findVersion(projectId, fileId, versionId).getContent();
    }

    // RESTORE VERSION
    @Override
    public FileContentDTO restoreVersion(Long projectId, Long fileId, Long versionId, String expectedVersion) {
        GeneratedFile file = findWritableFile(projectId, fileId);
        FileVersion version = findVersion(projectId, fileId, versionId);
        assertNotStale(file, expectedVersion, version.getContent());
        snapshot(file, "BEFORE_RESTORE");
        file.setFileContent(version.getContent());
        GeneratedFile saved = generatedFileRepository.save(file);
        activityLogService.record(projectId, saved.getFilePath(), "RESTORE", "MANUAL",
                "File restored: " + saved.getFilePath());
        notificationService.log(projectId, "File restored",
                "Project file '" + saved.getFilePath() + "' was restored to an earlier version.");
        return FileContentDTO.fromEntity(saved);
    }

    // OVERWRITE PROTECTION
    private void assertNotStale(GeneratedFile file, String expectedVersion, String incomingContent) {
        if (expectedVersion == null || expectedVersion.isBlank()) return;
        String current = ContentVersion.of(file.getFileContent());
        if (current.equals(expectedVersion)) return;
        if (Objects.equals(file.getFileContent(), incomingContent)) return;

        Long editorId = fileVersionRepository.findByFileIdOrderByCreatedAtDesc(file.getId())
                .stream().findFirst().map(FileVersion::getAuthorUserId).orElse(null);
        String editorName = editorId == null ? null
                : userNames(List.of(editorId)).get(editorId);
        throw new FileConflictException(file.getId(), file.getFilePath(), file.getFileContent(),
                current, editorName,
                file.getUpdatedAt() == null ? null : file.getUpdatedAt().toString());
    }

    private Map<Long, String> userNames(java.util.Collection<Long> ids) {
        Map<Long, String> names = new java.util.HashMap<>();
        if (ids == null || ids.isEmpty()) return names;
        for (User user : userRepository.findAllById(ids)) {
            names.put(user.getId(),
                    user.getName() != null && !user.getName().isBlank() ? user.getName() : user.getEmail());
        }
        return names;
    }

    // VERSION LOOKUP
    private FileVersion findVersion(Long projectId, Long fileId, Long versionId) {
        return fileVersionRepository.findByIdAndProjectId(versionId, projectId)
                .filter(version -> Objects.equals(version.getFileId(), fileId))
                .orElseThrow(() -> new ResourceNotFoundException("Version not found with id: " + versionId));
    }

    // SNAPSHOT CREATION
    private void snapshot(GeneratedFile file, String reason) {
        FileVersion version = new FileVersion();
        version.setFileId(file.getId());
        version.setProjectId(file.getProjectId());
        version.setFilePath(file.getFilePath());
        version.setContent(file.getFileContent());
        version.setReason(reason);
        try {
            version.setAuthorUserId(currentUserProvider.getCurrentUserId());
        } catch (RuntimeException ignored) {
            // Allows tests without an authenticated user.
        }
        fileVersionRepository.save(version);
        List<FileVersion> all = fileVersionRepository.findByFileIdOrderByCreatedAtDesc(file.getId());
        if (all != null && all.size() > MAX_VERSIONS_PER_FILE) {
            fileVersionRepository.deleteAll(all.subList(MAX_VERSIONS_PER_FILE, all.size()));
        }
    }

    private String resolveUpdateReason(String source) {
        return "AI".equalsIgnoreCase(source) ? "AI_EDIT" : "MANUAL_EDIT";
    }

    private String resolveCreateReason(String source) {
        return "AI".equalsIgnoreCase(source) ? "AI_CREATE" : "MANUAL_CREATE";
    }

    private String resolveFileType(String filePath, String requestedType) {
        if (requestedType != null && !requestedType.isBlank()) return requestedType.trim();
        int lastDot = filePath.lastIndexOf('.');
        int lastSlash = filePath.lastIndexOf('/');
        if (lastDot > lastSlash && lastDot < filePath.length() - 1) {
            return filePath.substring(lastDot + 1).toLowerCase();
        }
        return "text";
    }
}
