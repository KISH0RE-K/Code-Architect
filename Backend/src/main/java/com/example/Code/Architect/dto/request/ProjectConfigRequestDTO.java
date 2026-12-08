package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.Size;

public class ProjectConfigRequestDTO {
    @Size(max = 100, message = "Project type must be at most 100 characters")
    private String projectType;

    @Size(max = 100, message = "Architecture must be at most 100 characters")
    private String architecture;

    @Size(max = 100, message = "Backend framework must be at most 100 characters")
    private String backendFramework;

    @Size(max = 100, message = "Frontend framework must be at most 100 characters")
    private String frontendFramework;

    @Size(max = 100, message = "Database type must be at most 100 characters")
    private String databaseType;

    public ProjectConfigRequestDTO() {}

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
}