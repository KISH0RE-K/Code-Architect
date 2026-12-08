package com.example.Code.Architect.entity;

import jakarta.persistence.*;

import java.time.Instant;

/** Snapshot of a file's content taken before it was overwritten or deleted. */
@Entity
@Table(name = "file_versions", indexes = @Index(name = "ix_file_versions_file", columnList = "file_id"))
public class FileVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "file_id", nullable = false)
    private Long fileId;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(length = 500)
    private String filePath;

    @Column(columnDefinition = "LONGTEXT")
    private String content;

    private Long authorUserId;

    @Column(length = 40)
    private String reason;

    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public Long getFileId() { return fileId; }
    public void setFileId(Long fileId) { this.fileId = fileId; }
    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }
    public String getFilePath() { return filePath; }
    public void setFilePath(String filePath) { this.filePath = filePath; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public Long getAuthorUserId() { return authorUserId; }
    public void setAuthorUserId(Long authorUserId) { this.authorUserId = authorUserId; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public Instant getCreatedAt() { return createdAt; }
}
