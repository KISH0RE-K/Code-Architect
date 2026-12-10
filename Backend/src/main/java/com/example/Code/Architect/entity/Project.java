package com.example.Code.Architect.entity;

import jakarta.persistence.*;
import java.time.Instant;

import com.example.Code.Architect.constants.ProjectStatus;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long userId;

    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    // Overall project lifecycle status
    @Column(length = 30)
    private String status = ProjectStatus.PENDING;

    // GitHub integration status
    @Column(length = 30)
    private String githubStatus = ProjectStatus.GITHUB_NOT_CONNECTED;

    // Vercel integration status
    @Column(length = 30)
    private String vercelStatus = ProjectStatus.VERCEL_NOT_DEPLOYED;

    private String githubUrl;

    private String liveUrl;

    private String vercelDeploymentId;

    private String vercelProjectName;

    @Column(columnDefinition = "TEXT")
    private String vercelErrorMessage;

    // Render integration status
    @Column(length = 30)
    private String renderStatus = ProjectStatus.RENDER_NOT_DEPLOYED;

    @Column(length = 120)
    private String renderServiceId;

    @Column(length = 120)
    private String renderServiceName;

    @Column(length = 120)
    private String renderDeploymentId;

    private String renderLiveUrl;

    @Column(length = 120)
    private String renderBranch;

    @Column(length = 80)
    private String renderCommitSha;

    @Column(length = 64)
    private String renderDeployedAt;

    @Column(columnDefinition = "TEXT")
    private String renderErrorMessage;

    // Generation tracking
    private Integer generationProgress = 0;

    private String generationStage = "NOT_STARTED";

    private Integer totalFiles = 0;

    private Integer generatedFiles = 0;

    @Column(columnDefinition = "TEXT")
    private String generationMessage;

    // Failure tracking
    @Column(length = 50)
    private String failedStage;

    @Column(columnDefinition = "TEXT")
    private String failureMessage;

    private Instant createdAt = Instant.now();

    private Instant updatedAt = Instant.now();

    // Set when the owner moves the project to trash; null = active.
    private Instant deletedAt;

    public Project() {
    }

    public Project(Long userId, String name, String description) {
        this.userId = userId;
        this.name = name;
        this.description = description;

        this.status = ProjectStatus.PENDING;
        this.githubStatus = ProjectStatus.GITHUB_NOT_CONNECTED;
        this.vercelStatus = ProjectStatus.VERCEL_NOT_DEPLOYED;
        this.renderStatus = ProjectStatus.RENDER_NOT_DEPLOYED;
    }

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    // Normalize overall project status
    public String getStatus() {
        return normalizeProjectStatus(status);
    }

    public void setStatus(String status) {
        this.status = normalizeProjectStatus(status);
    }

    private String normalizeProjectStatus(String value) {

        if (value == null || value.isBlank()) {
            return ProjectStatus.PENDING;
        }

        String normalized = value.trim()
                .toUpperCase()
                .replace('-', '_')
                .replace(' ', '_');

        return switch (normalized) {

            case "CREATED", "GENERATING",
                 "IN_PROGRESS", "PROCESSING",
                 "PUSHING", "DEPLOYING" ->
                    ProjectStatus.PENDING;

            case "READY", "COMPLETED",
                 "COMPLETE", "SUCCESS",
                 "SUCCESSFUL" ->
                    ProjectStatus.GENERATED;

            case "ERROR" ->
                    ProjectStatus.FAILED;

            case "PENDING" ->
                    ProjectStatus.PENDING;

            case "GENERATED" ->
                    ProjectStatus.GENERATED;

            case "PUSHED" ->
                    ProjectStatus.PUSHED;

            case "DEPLOYED" ->
                    ProjectStatus.DEPLOYED;

            case "FAILED" ->
                    ProjectStatus.FAILED;

            default ->
                    ProjectStatus.PENDING;
        };
    }

    public String getGithubStatus() {
        return githubStatus;
    }

    public void setGithubStatus(String githubStatus) {
        this.githubStatus = githubStatus;
    }

    public String getVercelStatus() {
        return vercelStatus;
    }

    public void setVercelStatus(String vercelStatus) {
        this.vercelStatus = vercelStatus;
    }

    public String getGithubUrl() {
        return githubUrl;
    }

    public void setGithubUrl(String githubUrl) {
        this.githubUrl = githubUrl;
    }

    public String getLiveUrl() {
        return liveUrl;
    }

    public void setLiveUrl(String liveUrl) {
        this.liveUrl = liveUrl;
    }

    public String getVercelDeploymentId() {
        return vercelDeploymentId;
    }

    public void setVercelDeploymentId(String vercelDeploymentId) {
        this.vercelDeploymentId = vercelDeploymentId;
    }

    public String getVercelProjectName() {
        return vercelProjectName;
    }

    public void setVercelProjectName(String vercelProjectName) {
        this.vercelProjectName = vercelProjectName;
    }

    public String getVercelErrorMessage() {
        return vercelErrorMessage;
    }

    public void setVercelErrorMessage(String vercelErrorMessage) {
        this.vercelErrorMessage = vercelErrorMessage;
    }

    public String getRenderStatus() {
        return (renderStatus == null || renderStatus.isBlank())
                ? ProjectStatus.RENDER_NOT_DEPLOYED
                : renderStatus;
    }

    public void setRenderStatus(String renderStatus) {
        this.renderStatus = renderStatus;
    }

    public String getRenderServiceId() {
        return renderServiceId;
    }

    public void setRenderServiceId(String renderServiceId) {
        this.renderServiceId = renderServiceId;
    }

    public String getRenderServiceName() {
        return renderServiceName;
    }

    public void setRenderServiceName(String renderServiceName) {
        this.renderServiceName = renderServiceName;
    }

    public String getRenderDeploymentId() {
        return renderDeploymentId;
    }

    public void setRenderDeploymentId(String renderDeploymentId) {
        this.renderDeploymentId = renderDeploymentId;
    }

    public String getRenderLiveUrl() {
        return renderLiveUrl;
    }

    public void setRenderLiveUrl(String renderLiveUrl) {
        this.renderLiveUrl = renderLiveUrl;
    }

    public String getRenderBranch() {
        return renderBranch;
    }

    public void setRenderBranch(String renderBranch) {
        this.renderBranch = renderBranch;
    }

    public String getRenderCommitSha() {
        return renderCommitSha;
    }

    public void setRenderCommitSha(String renderCommitSha) {
        this.renderCommitSha = renderCommitSha;
    }

    public String getRenderDeployedAt() {
        return renderDeployedAt;
    }

    public void setRenderDeployedAt(String renderDeployedAt) {
        this.renderDeployedAt = renderDeployedAt;
    }

    public String getRenderErrorMessage() {
        return renderErrorMessage;
    }

    public void setRenderErrorMessage(String renderErrorMessage) {
        this.renderErrorMessage = renderErrorMessage;
    }

    public Integer getGenerationProgress() {
        return generationProgress;
    }

    public void setGenerationProgress(Integer generationProgress) {
        this.generationProgress = generationProgress;
    }

    public String getGenerationStage() {
        return generationStage;
    }

    public void setGenerationStage(String generationStage) {
        this.generationStage = generationStage;
    }

    public Integer getTotalFiles() {
        return totalFiles;
    }

    public void setTotalFiles(Integer totalFiles) {
        this.totalFiles = totalFiles;
    }

    public Integer getGeneratedFiles() {
        return generatedFiles;
    }

    public void setGeneratedFiles(Integer generatedFiles) {
        this.generatedFiles = generatedFiles;
    }

    public String getGenerationMessage() {
        return generationMessage;
    }

    public void setGenerationMessage(String generationMessage) {
        this.generationMessage = generationMessage;
    }

    public String getFailedStage() {
        return failedStage;
    }

    public void setFailedStage(String failedStage) {
        this.failedStage = failedStage;
    }

    public String getFailureMessage() {
        return failureMessage;
    }

    public void setFailureMessage(String failureMessage) {
        this.failureMessage = failureMessage;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public void setDeletedAt(Instant deletedAt) {
        this.deletedAt = deletedAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}