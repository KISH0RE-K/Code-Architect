package com.example.Code.Architect.dto.response;

import com.example.Code.Architect.entity.GeneratedFile;
import java.time.Instant;

public class FileContentDTO {

    private Long id;
    private Long projectId;
    private String filePath;
    private String fileType;
    private String content;
    private Instant updatedAt;
    private String version;

    public FileContentDTO() {}

    public static FileContentDTO fromEntity(GeneratedFile file) {
        FileContentDTO dto = new FileContentDTO();
        dto.id = file.getId();
        dto.projectId = file.getProjectId();
        dto.filePath = file.getFilePath();
        dto.fileType = file.getFileType();
        dto.content = file.getFileContent();
        dto.updatedAt = file.getUpdatedAt();
        dto.version = com.example.Code.Architect.util.ContentVersion.of(file.getFileContent());
        return dto;
    }

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public String getFilePath() { return filePath; }
    public String getFileType() { return fileType; }
    public String getContent() { return content; }
    public Instant getUpdatedAt() { return updatedAt; }
    public String getVersion() { return version; }
}