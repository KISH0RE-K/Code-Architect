package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.Size;

public class RenderDeployRequest {

    @Size(max = 100, message = "Render service name must be 100 characters or fewer")
    private String serviceName;

    // Optional TiDB Cloud / database runtime variables (never persisted to Git).
    private String dbUrl;
    private String dbUsername;
    private String dbPassword;

    public RenderDeployRequest() {}

    public String getServiceName() { return serviceName; }
    public void setServiceName(String serviceName) { this.serviceName = serviceName; }

    public String getDbUrl() { return dbUrl; }
    public void setDbUrl(String dbUrl) { this.dbUrl = dbUrl; }

    public String getDbUsername() { return dbUsername; }
    public void setDbUsername(String dbUsername) { this.dbUsername = dbUsername; }

    public String getDbPassword() { return dbPassword; }
    public void setDbPassword(String dbPassword) { this.dbPassword = dbPassword; }
}