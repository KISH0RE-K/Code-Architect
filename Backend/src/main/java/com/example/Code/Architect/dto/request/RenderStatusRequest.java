package com.example.Code.Architect.dto.request;

public class RenderStatusRequest {

    // Optional: defaults to the project's latest Render deployment ID.
    private String deploymentId;

    public RenderStatusRequest() {}

    public String getDeploymentId() { return deploymentId; }
    public void setDeploymentId(String deploymentId) { this.deploymentId = deploymentId; }
}