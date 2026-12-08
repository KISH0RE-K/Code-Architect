package com.example.Code.Architect.entity;

import jakarta.persistence.*;
import java.time.Instant;
@Entity
@Table(name = "project_configs")
public class ProjectConfig {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, unique = true)
    private Long projectId;
    private String projectType;
    private String architecture;
    private String backendFramework;
    private String frontendFramework;
    private String databaseType;
    private Instant createdAt = Instant.now();
    public ProjectConfig() {}
    public ProjectConfig(Long projectId, String projectType, String architecture,
                         String backendFramework, String frontendFramework, String databaseType) {
        this.projectId = projectId;
        this.projectType = projectType;
        this.architecture = architecture;
        this.backendFramework = backendFramework;
        this.frontendFramework = frontendFramework;
        this.databaseType = databaseType;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }
    public String getProjectType() { return projectType; }
    public void setProjectType(String projectType) { this.projectType = projectType; }
    public String getArchitecture() { return architecture; }
    public void setArchitecture(String architecture) { this.architecture = architecture; }
    public String getBackendFramework() { return backendFramework; }
    public void setBackendFramework(String backendFramework) { this.backendFramework = backendFramework; }
    public String getFrontendFramework() { return frontendFramework; }
    public void setFrontendFramework(String frontendFramework) { this.frontendFramework = frontendFramework; }
    public String getDatabaseType() { return databaseType; }
    public void setDatabaseType(String databaseType) { this.databaseType = databaseType; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
