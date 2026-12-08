package com.example.Code.Architect.dto.response;

import java.util.List;

public class GenerationResponseDTO {

    private Long projectId;
    private int filesGenerated;
    private String status;
    private List<FileSummary> manifest;

    public GenerationResponseDTO() {}

    public GenerationResponseDTO(Long projectId, int filesGenerated, String status, List<FileSummary> manifest) {
        this.projectId = projectId;
        this.filesGenerated = filesGenerated;
        this.status = status;
        this.manifest = manifest;
    }

    public static class FileSummary {
        private Long id;
        private String filePath;
        private String fileType;

        public FileSummary() {}

        public FileSummary(Long id, String filePath, String fileType) {
            this.id = id;
            this.filePath = filePath;
            this.fileType = fileType;
        }

        public Long getId() { return id; }
        public String getFilePath() { return filePath; }
        public String getFileType() { return fileType; }
    }

    public Long getProjectId() { return projectId; }
    public int getFilesGenerated() { return filesGenerated; }
    public String getStatus() { return status; }
    public List<FileSummary> getManifest() { return manifest; }
}