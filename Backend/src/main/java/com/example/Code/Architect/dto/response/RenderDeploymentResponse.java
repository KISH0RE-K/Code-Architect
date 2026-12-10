package com.example.Code.Architect.dto.response;

public class RenderDeploymentResponse {

    private String serviceId;
    private String serviceName;
    private String deploymentId;
    private String deploymentUrl;
    private String status;      // NOT_DEPLOYED, DEPLOYING, DEPLOYED, FAILED
    private String rawStatus;   // Render status e.g. build_in_progress, live, build_failed
    private String branch;
    private String commitSha;
    private String deployedAt;
    private String errorMessage;

    public RenderDeploymentResponse() {}

    public RenderDeploymentResponse(
            String serviceId,
            String serviceName,
            String deploymentId,
            String deploymentUrl,
            String status,
            String rawStatus,
            String branch,
            String commitSha,
            String deployedAt,
            String errorMessage) {
        this.serviceId = serviceId;
        this.serviceName = serviceName;
        this.deploymentId = deploymentId;
        this.deploymentUrl = deploymentUrl;
        this.status = status;
        this.rawStatus = rawStatus;
        this.branch = branch;
        this.commitSha = commitSha;
        this.deployedAt = deployedAt;
        this.errorMessage = errorMessage;
    }

    public String getServiceId() { return serviceId; }
    public void setServiceId(String serviceId) { this.serviceId = serviceId; }

    public String getServiceName() { return serviceName; }
    public void setServiceName(String serviceName) { this.serviceName = serviceName; }

    public String getDeploymentId() { return deploymentId; }
    public void setDeploymentId(String deploymentId) { this.deploymentId = deploymentId; }

    public String getDeploymentUrl() { return deploymentUrl; }
    public void setDeploymentUrl(String deploymentUrl) { this.deploymentUrl = deploymentUrl; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getRawStatus() { return rawStatus; }
    public void setRawStatus(String rawStatus) { this.rawStatus = rawStatus; }

    public String getBranch() { return branch; }
    public void setBranch(String branch) { this.branch = branch; }

    public String getCommitSha() { return commitSha; }
    public void setCommitSha(String commitSha) { this.commitSha = commitSha; }

    public String getDeployedAt() { return deployedAt; }
    public void setDeployedAt(String deployedAt) { this.deployedAt = deployedAt; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
}