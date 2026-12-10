package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.FileCreateRequestDTO;
import com.example.Code.Architect.dto.request.FileUpdateRequestDTO;
import com.example.Code.Architect.dto.response.FileContentDTO;
import com.example.Code.Architect.dto.response.FileSummaryDTO;
import java.util.List;

public interface WorkspaceFileService {

    List<FileSummaryDTO> getFilesByProjectId(Long projectId);

    FileContentDTO getFileContent(Long projectId, Long fileId);

    FileContentDTO updateFileContent(Long projectId, Long fileId, FileUpdateRequestDTO request);

    FileContentDTO createFile(Long projectId, FileCreateRequestDTO request);

    void deleteFile(Long projectId, Long fileId);

    List<java.util.Map<String, Object>> listVersions(Long projectId, Long fileId);

    String getVersionContent(Long projectId, Long fileId, Long versionId);

    FileContentDTO restoreVersion(Long projectId, Long fileId, Long versionId, String expectedVersion);

    default FileContentDTO restoreVersion(Long projectId, Long fileId, Long versionId) {
        return restoreVersion(projectId, fileId, versionId, null);
    }
}