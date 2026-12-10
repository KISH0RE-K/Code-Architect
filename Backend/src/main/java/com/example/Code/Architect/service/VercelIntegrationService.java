
package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.VercelDeployRequest;
import com.example.Code.Architect.dto.request.VercelStatusRequest;
import com.example.Code.Architect.dto.response.VercelDeploymentResponse;

public interface VercelIntegrationService {

    VercelDeploymentResponse deployProject(
            Long projectId,
            VercelDeployRequest request
    );

    VercelDeploymentResponse deployForUser(
            Long userId,
            Long projectId,
            VercelDeployRequest request,
            String backendApiUrl
    );
    /** Saves VITE_API_URL / REACT_APP_API_URL / NEXT_PUBLIC_API_URL and triggers a fresh Vercel build. */
    VercelDeploymentResponse upsertBackendUrlAndRedeploy(
            Long userId,
            Long projectId,
            VercelDeployRequest request,
            String backendApiUrl
    );

    VercelDeploymentResponse getDeploymentStatus(
            Long projectId,
            VercelStatusRequest request
    );

    /** Points production at an older READY deployment of this project (owner only). */
    VercelDeploymentResponse rollbackToDeployment(Long projectId, String deploymentId);

    /** Recent deployments of this project's Vercel project (newest first). */
    java.util.List<java.util.Map<String, Object>> listDeployments(Long projectId);

    /** Build log lines of one deployment of this project. */
    java.util.List<java.util.Map<String, Object>> getDeploymentLogs(Long projectId, String deploymentId);
}
