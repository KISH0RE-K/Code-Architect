
package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.Size;

public class VercelDeployRequest {

    @Size(
        max = 100,
        message = "Vercel project name must be 100 characters or fewer"
    )
    private String projectName;

    private boolean production = true;

    public VercelDeployRequest() {
    }

    public VercelDeployRequest(
        String projectName,
        boolean production
    ) {
        this.projectName = projectName;
        this.production = production;
    }

    public String getProjectName() {
        return projectName;
    }

    public void setProjectName(String projectName) {
        this.projectName = projectName;
    }

    public boolean isProduction() {
        return production;
    }

    public void setProduction(boolean production) {
        this.production = production;
    }
}
