package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.dto.request.FileCreateRequestDTO;
import com.example.Code.Architect.dto.request.FileUpdateRequestDTO;
import com.example.Code.Architect.dto.response.FileContentDTO;
import com.example.Code.Architect.dto.response.FileSummaryDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.FileVersionRepository;
import com.example.Code.Architect.entity.FileVersion;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.WorkspaceFileService;
import com.example.Code.Architect.service.NotificationService;
import com.example.Code.Architect.util.FilePathValidator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Service
@Transactional
public class WorkspaceFileServiceImpl implements WorkspaceFileService {

    private final ProjectRepository projectRepository;
    private final GeneratedFileRepository generatedFileRepository;
    private final CurrentUserProvider currentUserProvider;
    private final NotificationService notificationService;
    private final FileVersionRepository fileVersionRepository;

    // Keep the newest N snapshots per file.
    private static final int MAX_VERSIONS_PER_FILE = 30;

    public WorkspaceFileServiceImpl(
        ProjectRepository projectRepository,
        GeneratedFileRepository generatedFileRepository,
        CurrentUserProvider currentUserProvider,
        NotificationService notificationService,
        FileVersionRepository fileVersionRepository) {

    this.fileVersionRepository = fileVersionRepository;
    this.projectRepository = projectRepository;
    this.generatedFileRepository = generatedFileRepository;
    this.currentUserProvider = currentUserProvider;
    this.notificationService = notificationService;
}

    // Owner or any collaborator may read.
    private void verifyProjectOwnership(Long projectId) {
        Long userId = currentUserProvider.getCurrentUserId();
        projectRepository.findReadableById(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
    }

    // Owner or EDITOR may write; a VIEWER gets 403, a stranger 404.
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
                .filter(f -> Objects.equals(f.getProjectId(), projectId))
                .orElseThrow(() -> new ResourceNotFoundException("File not found with id: " + fileId));
    }

    @Override
    public List<FileSummaryDTO> getFilesByProjectId(Long projectId) {
        verifyProjectOwnership(projectId);
        return generatedFileRepository.findByProjectId(projectId)
                .stream()
                .map(FileSummaryDTO::fromEntity)
                .toList();
    }

    @Override
    public FileContentDTO getFileContent(Long projectId, Long fileId) {
        return FileContentDTO.fromEntity(findOwnedFile(projectId, fileId));
    }

    @Override
public FileContentDTO updateFileContent(
        Long projectId,
        Long fileId,
        FileUpdateRequestDTO request) {

    GeneratedFile file = findWritableFile(projectId, fileId);

    if (!Objects.equals(file.getFileContent(), request.getContent())) {
        snapshot(file, "EDIT");
    }

    file.setFileContent(request.getContent());

    GeneratedFile updated = generatedFileRepository.save(file);

    notificationService.log(
            projectId,
            "File updated",
            "Project file '" + updated.getFilePath() + "' was modified."
    );

    return FileContentDTO.fromEntity(updated);
}

    @Override
public FileContentDTO createFile(
        Long projectId,
        FileCreateRequestDTO request) {

    verifyCanWrite(projectId);

    String safePath =
            FilePathValidator.validateAndNormalize(request.getFilePath());

    if (generatedFileRepository
            .findByProjectIdAndFilePath(projectId, safePath)
            .isPresent()) {

        throw new IllegalArgumentException(
                "File already exists: " + safePath
        );
    }

    String fileType = resolveFileType(
            safePath,
            request.getFileType()
    );

    String content = request.getContent() != null
            ? request.getContent()
            : "";

    GeneratedFile saved = generatedFileRepository.save(
            new GeneratedFile(projectId, safePath, fileType, content)
    );

    notificationService.log(
            projectId,
            "File created",
            "New project file '" + saved.getFilePath() + "' was created."
    );

    return FileContentDTO.fromEntity(saved);
}

    @Override
public void deleteFile(Long projectId, Long fileId) {

    GeneratedFile file = findWritableFile(projectId, fileId);

    String filePath = file.getFilePath();

    generatedFileRepository.delete(file);

    notificationService.log(
            projectId,
            "File deleted",
            "Project file '" + filePath + "' was deleted."
    );
}

    // =========================================================
    // VERSION HISTORY
    // =========================================================

    @Override
    public List<java.util.Map<String, Object>> listVersions(Long projectId, Long fileId) {
        findOwnedFile(projectId, fileId);
        return fileVersionRepository.findByFileIdOrderByCreatedAtDesc(fileId).stream()
                .map(v -> {
                    java.util.Map<String, Object> row = new java.util.LinkedHashMap<>();
                    row.put("id", v.getId());
                    row.put("createdAt", v.getCreatedAt());
                    row.put("reason", v.getReason());
                    row.put("size", v.getContent() == null ? 0 : v.getContent().length());
                    return row;
                })
                .toList();
    }

    @Override
    public String getVersionContent(Long projectId, Long fileId, Long versionId) {
        findOwnedFile(projectId, fileId);
        return findVersion(projectId, fileId, versionId).getContent();
    }

    @Override
    public FileContentDTO restoreVersion(Long projectId, Long fileId, Long versionId) {
        GeneratedFile file = findWritableFile(projectId, fileId);
        FileVersion version = findVersion(projectId, fileId, versionId);

        snapshot(file, "BEFORE_RESTORE"); // restoring is itself undoable
        file.setFileContent(version.getContent());
        GeneratedFile saved = generatedFileRepository.save(file);

        notificationService.log(projectId, "File restored",
                "Project file '" + saved.getFilePath() + "' was restored to an earlier version.");
        return FileContentDTO.fromEntity(saved);
    }

    private FileVersion findVersion(Long projectId, Long fileId, Long versionId) {
        return fileVersionRepository.findByIdAndProjectId(versionId, projectId)
                .filter(v -> Objects.equals(v.getFileId(), fileId))
                .orElseThrow(() -> new ResourceNotFoundException("Version not found with id: " + versionId));
    }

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
            // no authenticated user (tests)
        }
        fileVersionRepository.save(version);

        List<FileVersion> all = fileVersionRepository.findByFileIdOrderByCreatedAtDesc(file.getId());
        if (all != null && all.size() > MAX_VERSIONS_PER_FILE) {
            fileVersionRepository.deleteAll(all.subList(MAX_VERSIONS_PER_FILE, all.size()));
        }
    }

    private String resolveFileType(String filePath, String requestedType) {
        if (requestedType != null && !requestedType.isBlank()) {
            return requestedType.trim();
        }
        int lastDot = filePath.lastIndexOf('.');
        int lastSlash = filePath.lastIndexOf('/');
        if (lastDot > lastSlash && lastDot < filePath.length() - 1) {
            return filePath.substring(lastDot + 1).toLowerCase();
        }
        return "text";
    }
}