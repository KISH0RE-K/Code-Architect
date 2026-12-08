
package com.example.Code.Architect.dto.response;

public class GenerationProgressDTO {

    private Long projectId;
    private String projectName;
    private String status;
    private String generationStage;
    private Integer generationProgress;
    private Integer generatedFiles;
    private Integer totalFiles;
    private String generationMessage;
    private boolean completed;
    private boolean failed;

    public GenerationProgressDTO() {
    }

    public GenerationProgressDTO(
            Long projectId,
            String projectName,
            String status,
            String generationStage,
            Integer generationProgress,
            Integer generatedFiles,
            Integer totalFiles,
            String generationMessage,
            boolean completed,
            boolean failed
    ) {
        this.projectId = projectId;
        this.projectName = projectName;
        this.status = status;
        this.generationStage = generationStage;
        this.generationProgress = generationProgress;
        this.generatedFiles = generatedFiles;
        this.totalFiles = totalFiles;
        this.generationMessage = generationMessage;
        this.completed = completed;
        this.failed = failed;
    }

    public Long getProjectId() {
        return projectId;
    }

    public void setProjectId(Long projectId) {
        this.projectId = projectId;
    }

    public String getProjectName() {
        return projectName;
    }

    public void setProjectName(String projectName) {
        this.projectName = projectName;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getGenerationStage() {
        return generationStage;
    }

    public void setGenerationStage(String generationStage) {
        this.generationStage = generationStage;
    }

    public Integer getGenerationProgress() {
        return generationProgress;
    }

    public void setGenerationProgress(Integer generationProgress) {
        this.generationProgress = generationProgress;
    }

    public Integer getGeneratedFiles() {
        return generatedFiles;
    }

    public void setGeneratedFiles(Integer generatedFiles) {
        this.generatedFiles = generatedFiles;
    }

    public Integer getTotalFiles() {
        return totalFiles;
    }

    public void setTotalFiles(Integer totalFiles) {
        this.totalFiles = totalFiles;
    }

    public String getGenerationMessage() {
        return generationMessage;
    }

    public void setGenerationMessage(String generationMessage) {
        this.generationMessage = generationMessage;
    }

    public boolean isCompleted() {
        return completed;
    }

    public void setCompleted(boolean completed) {
        this.completed = completed;
    }

    public boolean isFailed() {
        return failed;
    }

    public void setFailed(boolean failed) {
        this.failed = failed;
    }
}
