package com.example.Code.Architect.dto.response;

import com.example.Code.Architect.entity.Project;
import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.Instant;

public class ProjectResponseDTO {

    private Long id;
    private String name;
    private String description;

    private String status;
    private String githubStatus;
    private String vercelStatus;

    private String failedStage;
    private String failureMessage;

    private String githubUrl;
    private String liveUrl;

    // Required by ManageVercel.jsx to restore deployment details after reload.
    private String vercelDeploymentId;
    private String vercelProjectName;
    private String vercelErrorMessage;
    private String renderStatus;
    private String renderServiceId;
    private String renderServiceName;
    private String renderDeploymentId;
    private String renderLiveUrl;
    private String renderBranch;
    private String renderCommitSha;
    private String renderDeployedAt;
    private String renderErrorMessage;

    @JsonFormat(
        pattern = "yyyy-MM-dd HH:mm:ss",
        timezone = "Asia/Kolkata"
    )
    private Instant createdAt;

    // OWNER, EDITOR or VIEWER for the requesting user.
        // OWNER, EDITOR or VIEWER for the requesting user.
    private String role = "OWNER";

    // Filled only for projects shared with the requesting user.
    private String ownerName;
    private String ownerEmail;

    public String getOwnerName() { return ownerName; }
    public void setOwnerName(String ownerName) { this.ownerName = ownerName; }
    public String getOwnerEmail() { return ownerEmail; }
    public void setOwnerEmail(String ownerEmail) { this.ownerEmail = ownerEmail; }

    // For owned projects: number of collaborators the project is shared with.
    private int collaboratorCount = 0;

    // Pinned by the requesting user.
    private boolean pinned = false;

    public boolean isPinned() { return pinned; }
    public void setPinned(boolean pinned) { this.pinned = pinned; }

    // Trash info (only filled for trashed projects).
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss", timezone = "Asia/Kolkata")
    private Instant deletedAt;
    private Integer daysLeft;

    public Instant getDeletedAt() { return deletedAt; }
    public Integer getDaysLeft() { return daysLeft; }
    public void setDaysLeft(Integer daysLeft) { this.daysLeft = daysLeft; }

    public int getCollaboratorCount() { return collaboratorCount; }
    public void setCollaboratorCount(int collaboratorCount) { this.collaboratorCount = collaboratorCount; }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public ProjectResponseDTO() {
    }

    public static ProjectResponseDTO fromEntity(Project project) {

        ProjectResponseDTO dto = new ProjectResponseDTO();

        dto.id = project.getId();
        dto.name = project.getName();
        dto.description = project.getDescription();

        dto.status = project.getStatus();
        dto.githubStatus = project.getGithubStatus();
        dto.vercelStatus = project.getVercelStatus();

        dto.failedStage = project.getFailedStage();
        dto.failureMessage = project.getFailureMessage();

        dto.githubUrl = project.getGithubUrl();
        dto.liveUrl = project.getLiveUrl();
        dto.vercelDeploymentId = project.getVercelDeploymentId();

        dto.createdAt = project.getCreatedAt();

        dto.liveUrl = project.getLiveUrl();
        dto.vercelDeploymentId = project.getVercelDeploymentId();
        dto.vercelProjectName = project.getVercelProjectName();
        dto.vercelErrorMessage = project.getVercelErrorMessage();
        dto.renderStatus = project.getRenderStatus();
        dto.renderServiceId = project.getRenderServiceId();
        dto.renderServiceName = project.getRenderServiceName();
        dto.renderDeploymentId = project.getRenderDeploymentId();
        dto.renderLiveUrl = project.getRenderLiveUrl();
        dto.renderBranch = project.getRenderBranch();
        dto.renderCommitSha = project.getRenderCommitSha();
        dto.renderDeployedAt = project.getRenderDeployedAt();
        dto.renderErrorMessage = project.getRenderErrorMessage();
        dto.deletedAt = project.getDeletedAt();
        dto.createdAt = project.getCreatedAt();

        return dto;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public String getStatus() {
        return status;
    }

    public String getGithubStatus() {
        return githubStatus;
    }

    public String getVercelStatus() {
        return vercelStatus;
    }

    public String getVercelProjectName() { return vercelProjectName; }
    public String getVercelErrorMessage() { return vercelErrorMessage; }
    public String getRenderStatus() { return renderStatus; }
    public String getRenderServiceId() { return renderServiceId; }
    public String getRenderServiceName() { return renderServiceName; }
    public String getRenderDeploymentId() { return renderDeploymentId; }
    public String getRenderLiveUrl() { return renderLiveUrl; }
    public String getRenderBranch() { return renderBranch; }
    public String getRenderCommitSha() { return renderCommitSha; }
    public String getRenderDeployedAt() { return renderDeployedAt; }
    public String getRenderErrorMessage() { return renderErrorMessage; }

    public String getFailedStage() {
        return failedStage;
    }

    public String getFailureMessage() {
        return failureMessage;
    }

    public String getGithubUrl() {
        return githubUrl;
    }

    public String getLiveUrl() {
        return liveUrl;
    }

    public String getVercelDeploymentId() {
        return vercelDeploymentId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
