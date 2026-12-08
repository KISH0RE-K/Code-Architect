
package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.VercelDeployRequest;
import com.example.Code.Architect.dto.request.VercelStatusRequest;
import com.example.Code.Architect.dto.response.VercelDeploymentResponse;

public interface VercelIntegrationService {

    VercelDeploymentResponse deployProject(
            Long projectId,
            VercelDeployRequest request
    );

    VercelDeploymentResponse getDeploymentStatus(
            Long projectId,
            VercelStatusRequest request
    );

    /** Recent deployments of this project's Vercel project (newest first). */
    java.util.List<java.util.Map<String, Object>> listDeployments(Long projectId);

    /** Build log lines of one deployment of this project. */
    java.util.List<java.util.Map<String, Object>> getDeploymentLogs(Long projectId, String deploymentId);
}
