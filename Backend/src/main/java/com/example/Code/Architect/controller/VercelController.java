
package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.VercelDeployRequest;
import com.example.Code.Architect.dto.request.VercelStatusRequest;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.VercelDeploymentResponse;
import com.example.Code.Architect.service.VercelIntegrationService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/vercel")
public class VercelController {

    private final VercelIntegrationService vercelIntegrationService;

    public VercelController(
            VercelIntegrationService vercelIntegrationService) {

        this.vercelIntegrationService =
                vercelIntegrationService;
    }

    @PostMapping("/deploy")
    public ResponseEntity<ApiResponse<VercelDeploymentResponse>>
    deployProject(
            @PathVariable Long projectId,
            @Valid @RequestBody VercelDeployRequest request) {

        VercelDeploymentResponse response =
                vercelIntegrationService.deployProject(
                        projectId,
                        request
                );

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project deployed to Vercel successfully",
                        response
                )
        );
    }

    @PostMapping("/status")
    public ResponseEntity<ApiResponse<VercelDeploymentResponse>>
    getDeploymentStatus(
            @PathVariable Long projectId,
            @Valid @RequestBody VercelStatusRequest request) {

        VercelDeploymentResponse response =
                vercelIntegrationService.getDeploymentStatus(
                        projectId,
                        request
                );

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Vercel deployment status retrieved successfully",
                        response
                )
        );
    }

    @GetMapping("/deployments")
    public ResponseEntity<ApiResponse<java.util.List<java.util.Map<String, Object>>>>
    listDeployments(@PathVariable Long projectId) {
        return ResponseEntity.ok(ApiResponse.success("Deployments retrieved",
                vercelIntegrationService.listDeployments(projectId)));
    }

    @PostMapping("/deployments/{deploymentId}/rollback")
    public ResponseEntity<ApiResponse<VercelDeploymentResponse>> rollback(
            @PathVariable Long projectId, @PathVariable String deploymentId) {
        return ResponseEntity.ok(ApiResponse.success("Rolled back to the selected deployment",
                vercelIntegrationService.rollbackToDeployment(projectId, deploymentId)));
    }

    @GetMapping("/deployments/{deploymentId}/logs")
    public ResponseEntity<ApiResponse<java.util.List<java.util.Map<String, Object>>>>
    deploymentLogs(@PathVariable Long projectId, @PathVariable String deploymentId) {
        return ResponseEntity.ok(ApiResponse.success("Build logs retrieved",
                vercelIntegrationService.getDeploymentLogs(projectId, deploymentId)));
    }
}
