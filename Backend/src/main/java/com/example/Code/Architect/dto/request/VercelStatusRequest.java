package com.example.Code.Architect.dto.request;

public class VercelStatusRequest {

    // Optional: defaults to the project's latest deployment.
    private String deploymentId;

    public VercelStatusRequest() {
    }

    public String getDeploymentId() {
        return deploymentId;
    }

    public void setDeploymentId(String deploymentId) {
        this.deploymentId = deploymentId;
    }
}
