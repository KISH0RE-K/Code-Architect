package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.Size;

public class CombinedDeployRequest {

    @Size(max = 100, message = "Vercel project name must be 100 characters or fewer")
    private String projectName;

    @Size(max = 100, message = "Render service name must be 100 characters or fewer")
    private String serviceName;

    private boolean production = true;

    private String dbUrl;
    private String dbUsername;
    private String dbPassword;

    public CombinedDeployRequest() {}

    public String getProjectName() { return projectName; }
    public void setProjectName(String projectName) { this.projectName = projectName; }

    public String getServiceName() { return serviceName; }
    public void setServiceName(String serviceName) { this.serviceName = serviceName; }

    public boolean isProduction() { return production; }
    public void setProduction(boolean production) { this.production = production; }

    public String getDbUrl() { return dbUrl; }
    public void setDbUrl(String dbUrl) { this.dbUrl = dbUrl; }

    public String getDbUsername() { return dbUsername; }
    public void setDbUsername(String dbUsername) { this.dbUsername = dbUsername; }

    public String getDbPassword() { return dbPassword; }
    public void setDbPassword(String dbPassword) { this.dbPassword = dbPassword; }
}