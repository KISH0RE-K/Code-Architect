
package com.example.Code.Architect.dto.response;

public class VercelDeploymentResponse {

    private String deploymentId;
    private String projectName;
    private String deploymentUrl;
    private String status;
    private String readyState;

    public VercelDeploymentResponse() {}

    public VercelDeploymentResponse(
            String deploymentId,
            String projectName,
            String deploymentUrl,
            String status,
            String readyState) {

        this.deploymentId = deploymentId;
        this.projectName = projectName;
        this.deploymentUrl = deploymentUrl;
        this.status = status;
        this.readyState = readyState;
    }

    public String getDeploymentId() {
        return deploymentId;
    }

    public void setDeploymentId(String deploymentId) {
        this.deploymentId = deploymentId;
    }

    public String getProjectName() {
        return projectName;
    }

    public void setProjectName(String projectName) {
        this.projectName = projectName;
    }

    public String getDeploymentUrl() {
        return deploymentUrl;
    }

    public void setDeploymentUrl(String deploymentUrl) {
        this.deploymentUrl = deploymentUrl;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getReadyState() {
        return readyState;
    }

    public void setReadyState(String readyState) {
        this.readyState = readyState;
    }
}
