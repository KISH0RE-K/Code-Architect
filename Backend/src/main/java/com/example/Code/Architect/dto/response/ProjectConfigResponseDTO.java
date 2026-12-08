package com.example.Code.Architect.dto.response;

import com.example.Code.Architect.entity.ProjectConfig;

import java.time.Instant;

public class ProjectConfigResponseDTO {
    private Long id;
    private Long projectId;
    private String projectType;
    private String architecture;
    private String backendFramework;
    private String frontendFramework;
    private String databaseType;
    private Instant createdAt;
    public ProjectConfigResponseDTO() {}
    public static ProjectConfigResponseDTO fromEntity(ProjectConfig config) {
        ProjectConfigResponseDTO dto = new ProjectConfigResponseDTO();
        dto.id = config.getId();
        dto.projectId = config.getProjectId();
        dto.projectType = config.getProjectType();
        dto.architecture = config.getArchitecture();
        dto.backendFramework = config.getBackendFramework();
        dto.frontendFramework = config.getFrontendFramework();
        dto.databaseType = config.getDatabaseType();
        dto.createdAt = config.getCreatedAt();
        return dto;
    }
    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public String getProjectType() { return projectType; }
    public String getArchitecture() { return architecture; }
    public String getBackendFramework() { return backendFramework; }
    public String getFrontendFramework() { return frontendFramework; }
    public String getDatabaseType() { return databaseType; }
    public Instant getCreatedAt() { return createdAt; }
}
