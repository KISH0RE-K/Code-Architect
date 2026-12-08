
package com.example.Code.Architect.controller;

import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.util.FilePathValidator;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@RestController
@RequestMapping("/api/v1/projects")
public class ProjectDownloadController {

    private final ProjectRepository projectRepository;
    private final GeneratedFileRepository generatedFileRepository;
    private final CurrentUserProvider currentUserProvider;

    public ProjectDownloadController(
            ProjectRepository projectRepository,
            GeneratedFileRepository generatedFileRepository,
            CurrentUserProvider currentUserProvider) {

        this.projectRepository = projectRepository;
        this.generatedFileRepository = generatedFileRepository;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping("/{projectId}/download")
    public ResponseEntity<byte[]> downloadProject(
            @PathVariable Long projectId) throws IOException {

        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository
                .findReadableById(projectId, userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        List<GeneratedFile> files =
                generatedFileRepository.findByProjectId(projectId);

        if (files == null || files.isEmpty()) {
            throw new IllegalStateException(
                    "No generated files available for download."
            );
        }

        ByteArrayOutputStream output = new ByteArrayOutputStream();

        Set<String> addedPaths = new HashSet<>();

        try (ZipOutputStream zip =
                     new ZipOutputStream(output, StandardCharsets.UTF_8)) {

            for (GeneratedFile file : files) {

                String path = FilePathValidator.validateAndNormalize(
                        file.getFilePath()
                );

                if (!addedPaths.add(path)) {
                    throw new IllegalStateException(
                            "Duplicate generated file path: " + path
                    );
                }

                ZipEntry entry = new ZipEntry(path);

                zip.putNextEntry(entry);

                String content = file.getFileContent() == null
                        ? ""
                        : file.getFileContent();

                zip.write(content.getBytes(StandardCharsets.UTF_8));

                zip.closeEntry();
            }
        }

        String safeName = project.getName()
                .replaceAll("[^a-zA-Z0-9._-]", "-");

        if (safeName.isBlank()) {
            safeName = "project";
        }

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/zip"))
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + safeName + ".zip\""
                )
                .body(output.toByteArray());
    }
}
