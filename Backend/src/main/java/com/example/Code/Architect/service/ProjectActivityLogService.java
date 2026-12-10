
package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.FileVersion;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.ProjectActivityLog;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.FileVersionRepository;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectActivityLogRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.security.CurrentUserProvider;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class ProjectActivityLogService {

    private final ProjectActivityLogRepository activityLogRepository;
    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;
    private final GeneratedFileRepository generatedFileRepository;
    private final FileVersionRepository fileVersionRepository;
    private final UserRepository userRepository;

    public ProjectActivityLogService(
            ProjectActivityLogRepository activityLogRepository,
            ProjectRepository projectRepository,
            CurrentUserProvider currentUserProvider,
            GeneratedFileRepository generatedFileRepository,
            FileVersionRepository fileVersionRepository,
            UserRepository userRepository) {

        this.activityLogRepository = activityLogRepository;
        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
        this.generatedFileRepository = generatedFileRepository;
        this.fileVersionRepository = fileVersionRepository;
        this.userRepository = userRepository;
    }

    // LIVE LOGGING
    @Transactional
    public void record(
            Long projectId,
            String filePath,
            String action,
            String source,
            String message) {

        Long userId = currentUserProvider.getCurrentUserId();

        activityLogRepository.save(
                new ProjectActivityLog(
                        projectId,
                        filePath,
                        action,
                        source,
                        userId,
                        message
                )
        );
    }

    // PROJECT LOGS
    @Transactional
    public List<ProjectActivityLog> getProjectLogs(Long projectId) {

        Long userId = currentUserProvider.getCurrentUserId();

        projectRepository.findReadableById(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        // Import historical activity before returning logs.
        importHistoricalLogs(projectId);

        List<ProjectActivityLog> logs =
                activityLogRepository.findTop200ByProjectIdOrderByCreatedAtDesc(
                        projectId
                );

        Map<Long, String> names = new HashMap<>();

        userRepository.findAllById(
                logs.stream()
                        .map(ProjectActivityLog::getActorUserId)
                        .filter(Objects::nonNull)
                        .distinct()
                        .toList()
        ).forEach(user ->
                names.put(
                        user.getId(),
                        user.getName() != null && !user.getName().isBlank()
                                ? user.getName()
                                : user.getEmail()
                )
        );

        logs.forEach(entry ->
                entry.setActorName(names.get(entry.getActorUserId()))
        );

        return logs;
    }

    // HISTORICAL LOG IMPORT
    private void importHistoricalLogs(Long projectId) {

        List<GeneratedFile> files =
                generatedFileRepository.findByProjectId(projectId);

        List<FileVersion> versions =
                fileVersionRepository.findByProjectIdOrderByCreatedAtDesc(
                        projectId
                );

        // Index creation versions by file ID.
        Map<Long, FileVersion> creationVersions = new HashMap<>();

        for (FileVersion version : versions) {

            String reason = version.getReason();

            if ("AI_CREATE".equalsIgnoreCase(reason)
                    || "MANUAL_CREATE".equalsIgnoreCase(reason)) {

                creationVersions.putIfAbsent(
                        version.getFileId(),
                        version
                );
            }
        }

        // Import CREATE events from GeneratedFile.
        for (GeneratedFile file : files) {

            String key = "FILE_CREATE_" + file.getId();

            if (activityLogRepository.existsByHistoricalKey(key)) {
                continue;
            }

            FileVersion creationVersion =
                    creationVersions.get(file.getId());

            String source = "MANUAL";
            Long actorId = null;

            if (creationVersion != null) {

                source = "AI_CREATE".equalsIgnoreCase(
                        creationVersion.getReason()
                ) ? "AI" : "MANUAL";

                actorId = creationVersion.getAuthorUserId();
            }

            Instant createdAt = file.getCreatedAt() != null
                    ? file.getCreatedAt()
                    : Instant.now();

            saveHistoricalLog(
                    projectId,
                    file.getFilePath(),
                    "CREATE",
                    source,
                    actorId,
                    "Historical file creation: " + file.getFilePath(),
                    createdAt,
                    key
            );
        }

        // Import recoverable historical changes from FileVersion.
        for (FileVersion version : versions) {

            String key = "FILE_VERSION_" + version.getId();

            if (activityLogRepository.existsByHistoricalKey(key)) {
                continue;
            }

            String reason = version.getReason();

            String action;
            String source;
            String message;

            if ("AI_EDIT".equalsIgnoreCase(reason)) {

                action = "UPDATE";
                source = "AI";
                message = "Historical AI file update";

            } else if ("MANUAL_EDIT".equalsIgnoreCase(reason)) {

                action = "UPDATE";
                source = "MANUAL";
                message = "Historical manual file update";

            } else if ("BEFORE_DELETE".equalsIgnoreCase(reason)) {

                action = "DELETE";
                source = "MANUAL";
                message = "Historical file deletion";

            } else if ("BEFORE_RESTORE".equalsIgnoreCase(reason)) {

                action = "RESTORE";
                source = "MANUAL";
                message = "Historical file restoration";

            } else {
                // CREATE events are already imported from GeneratedFile.
                continue;
            }

            saveHistoricalLog(
                    projectId,
                    version.getFilePath(),
                    action,
                    source,
                    version.getAuthorUserId(),
                    message + ": " + version.getFilePath(),
                    version.getCreatedAt(),
                    key
            );
        }
    }

    private void saveHistoricalLog(
            Long projectId,
            String filePath,
            String action,
            String source,
            Long actorUserId,
            String message,
            Instant createdAt,
            String historicalKey) {

        if (filePath == null || filePath.isBlank()) {
            return;
        }

        if (createdAt == null) {
            createdAt = Instant.now();
        }

        activityLogRepository.save(
                new ProjectActivityLog(
                        projectId,
                        filePath,
                        action,
                        source,
                        actorUserId,
                        message,
                        createdAt,
                        historicalKey
                )
        );
    }
}
