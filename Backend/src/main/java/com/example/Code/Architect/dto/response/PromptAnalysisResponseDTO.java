
package com.example.Code.Architect.dto.response;

import java.util.List;

public class PromptAnalysisResponseDTO {

    private String projectName;
    private String description;
    private String projectType;
    private String architecture;
    private String frontendFramework;
    private String backendFramework;
    private String databaseType;
    private List<String> features;

    public PromptAnalysisResponseDTO() {
    }

    public String getProjectName() {
        return projectName;
    }

    public void setProjectName(String projectName) {
        this.projectName = projectName;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getProjectType() {
        return projectType;
    }

    public void setProjectType(String projectType) {
        this.projectType = projectType;
    }

    public String getArchitecture() {
        return architecture;
    }

    public void setArchitecture(String architecture) {
        this.architecture = architecture;
    }

    public String getFrontendFramework() {
        return frontendFramework;
    }

    public void setFrontendFramework(String frontendFramework) {
        this.frontendFramework = frontendFramework;
    }

    public String getBackendFramework() {
        return backendFramework;
    }

    public void setBackendFramework(String backendFramework) {
        this.backendFramework = backendFramework;
    }

    public String getDatabaseType() {
        return databaseType;
    }

    public void setDatabaseType(String databaseType) {
        this.databaseType = databaseType;
    }

    public List<String> getFeatures() {
        return features;
    }

    public void setFeatures(List<String> features) {
        this.features = features;
    }
}
