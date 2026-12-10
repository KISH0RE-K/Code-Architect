package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.RenderDeployRequest;
import com.example.Code.Architect.dto.request.RenderStatusRequest;
import com.example.Code.Architect.dto.response.RenderDeploymentResponse;

import java.util.List;
import java.util.Map;

public interface RenderIntegrationService {

    RenderDeploymentResponse deployProject(Long projectId, RenderDeployRequest request);

    /** Runs a Render deploy for a pre-resolved user (safe to invoke from a background thread). */
    RenderDeploymentResponse deployForUser(
            Long userId,
            Long projectId,
            RenderDeployRequest request,
            String knownFrontendUrl);

    /** Merges FRONTEND_URL into an existing Render service without wiping other env vars. */
    void syncFrontendUrl(Long userId, String serviceId, String frontendUrl);

    RenderDeploymentResponse getDeploymentStatus(Long projectId, RenderStatusRequest request);

    List<Map<String, Object>> listDeployments(Long projectId);

    List<Map<String, Object>> getLogs(Long projectId, String type);

    /** Rolls the service back to an earlier deploy (owner only). */
    RenderDeploymentResponse rollbackToDeployment(Long projectId, String deployId);
}