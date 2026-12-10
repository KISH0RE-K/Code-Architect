package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.FileUpdateRequestDTO;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.FileContentDTO;
import com.example.Code.Architect.dto.response.FileSummaryDTO;
import com.example.Code.Architect.service.WorkspaceFileService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.example.Code.Architect.dto.request.FileCreateRequestDTO;
import org.springframework.http.HttpStatus;

import java.util.List;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/files")
public class WorkspaceFileController {

    private final WorkspaceFileService workspaceFileService;

    public WorkspaceFileController(WorkspaceFileService workspaceFileService) {
        this.workspaceFileService = workspaceFileService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<FileSummaryDTO>>> getProjectFiles(@PathVariable Long projectId) {
        List<FileSummaryDTO> files = workspaceFileService.getFilesByProjectId(projectId);
        return ResponseEntity.ok(ApiResponse.success("Workspace files retrieved successfully", files));
    }

    @GetMapping("/{fileId}")
    public ResponseEntity<ApiResponse<FileContentDTO>> getFileContent(
            @PathVariable Long projectId,
            @PathVariable Long fileId) {
        FileContentDTO file = workspaceFileService.getFileContent(projectId, fileId);
        return ResponseEntity.ok(ApiResponse.success("File content loaded successfully", file));
    }

    @PutMapping("/{fileId}")
    public ResponseEntity<ApiResponse<FileContentDTO>> updateFileContent(
            @PathVariable Long projectId,
            @PathVariable Long fileId,
            @Valid @RequestBody FileUpdateRequestDTO request) {
        FileContentDTO updated = workspaceFileService.updateFileContent(projectId, fileId, request);
        return ResponseEntity.ok(ApiResponse.success("File updated successfully", updated));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<FileContentDTO>> createFile(
            @PathVariable Long projectId,
            @Valid @RequestBody FileCreateRequestDTO request) {
        FileContentDTO created = workspaceFileService.createFile(projectId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("File created successfully", created));
    }

    @DeleteMapping("/{fileId}")
    public ResponseEntity<ApiResponse<Void>> deleteFile(
            @PathVariable Long projectId,
            @PathVariable Long fileId) {
        workspaceFileService.deleteFile(projectId, fileId);
        return ResponseEntity.ok(ApiResponse.success("File deleted successfully", null));
    }

    @GetMapping("/{fileId}/versions")
    public ResponseEntity<ApiResponse<List<java.util.Map<String, Object>>>> listVersions(
            @PathVariable Long projectId, @PathVariable Long fileId) {
        return ResponseEntity.ok(ApiResponse.success("Versions retrieved",
                workspaceFileService.listVersions(projectId, fileId)));
    }

    @GetMapping("/{fileId}/versions/{versionId}")
    public ResponseEntity<ApiResponse<java.util.Map<String, String>>> getVersion(
            @PathVariable Long projectId, @PathVariable Long fileId, @PathVariable Long versionId) {
        return ResponseEntity.ok(ApiResponse.success("Version retrieved",
                java.util.Map.of("content", java.util.Objects.toString(
                        workspaceFileService.getVersionContent(projectId, fileId, versionId), ""))));
    }

    @PostMapping("/{fileId}/versions/{versionId}/restore")
    public ResponseEntity<ApiResponse<FileContentDTO>> restoreVersion(
            @PathVariable Long projectId, @PathVariable Long fileId, @PathVariable Long versionId,
            @RequestParam(required = false) String expectedVersion) {
        return ResponseEntity.ok(ApiResponse.success("Version restored",
                workspaceFileService.restoreVersion(projectId, fileId, versionId, expectedVersion)));
    }
}
