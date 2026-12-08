package com.example.Code.Architect.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "generated_files")
public class GeneratedFile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long projectId;
    private String filePath;
    private String fileType;

    @Column(columnDefinition = "LONGTEXT")
    private String fileContent;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public GeneratedFile() {}

    public GeneratedFile(Long projectId, String filePath, String fileType, String fileContent) {
        this.projectId = projectId;
        this.filePath = filePath;
        this.fileType = fileType;
        this.fileContent = fileContent;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }

    public String getFilePath() { return filePath; }
    public void setFilePath(String filePath) { this.filePath = filePath; }

    public String getFileType() { return fileType; }
    public void setFileType(String fileType) { this.fileType = fileType; }

    public String getFileContent() { return fileContent; }
    public void setFileContent(String fileContent) { this.fileContent = fileContent; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}