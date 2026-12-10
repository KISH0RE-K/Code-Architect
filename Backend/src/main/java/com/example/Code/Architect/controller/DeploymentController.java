package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.CombinedDeployRequest;
import com.example.Code.Architect.dto.request.RenderDeployRequest;
import com.example.Code.Architect.dto.request.RenderStatusRequest;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.CombinedDeploymentResponse;
import com.example.Code.Architect.dto.response.RenderDeploymentResponse;
import com.example.Code.Architect.service.DeploymentOrchestrationService;
import com.example.Code.Architect.service.RenderIntegrationService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
public class DeploymentController {

    private final DeploymentOrchestrationService orchestrationService;
    private final RenderIntegrationService renderService;

    public DeploymentController(
            DeploymentOrchestrationService orchestrationService,
            RenderIntegrationService renderService) {
        this.orchestrationService = orchestrationService;
        this.renderService = renderService;
    }

    @PostMapping("/deploy")
    public ResponseEntity<ApiResponse<CombinedDeploymentResponse>> deployBoth(
            @PathVariable Long projectId,
            @Valid @RequestBody(required = false) CombinedDeployRequest request) {

        CombinedDeploymentResponse response =
                orchestrationService.deployBoth(projectId, request);

        String message;
        if (response.isVercelSuccess() && response.isRenderSuccess()) {
            message = "Frontend and backend deployments started.";
        } else if (response.isVercelSuccess() || response.isRenderSuccess()) {
            message = "Partial deployment started — check panel details for errors.";
        } else {
            message = "Deployments could not be started — check panel details.";
        }

        return ResponseEntity.ok(ApiResponse.success(message, response));
    }

    @PostMapping("/render/deploy")
    public ResponseEntity<ApiResponse<RenderDeploymentResponse>> deployRender(
            @PathVariable Long projectId,
            @Valid @RequestBody(required = false) RenderDeployRequest request) {

        RenderDeploymentResponse response =
                renderService.deployProject(projectId, request);

        return ResponseEntity.ok(
                ApiResponse.success("Backend deployed to Render successfully", response));
    }

    @PostMapping("/render/status")
    public ResponseEntity<ApiResponse<RenderDeploymentResponse>> getRenderStatus(
            @PathVariable Long projectId,
            @RequestBody(required = false) RenderStatusRequest request) {

        RenderDeploymentResponse response =
                renderService.getDeploymentStatus(projectId, request);

        return ResponseEntity.ok(
                ApiResponse.success("Render deployment status retrieved successfully", response));
    }

    @GetMapping("/render/deployments")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listRenderDeployments(
            @PathVariable Long projectId) {

        return ResponseEntity.ok(
                ApiResponse.success("Render deployments retrieved",
                        renderService.listDeployments(projectId)));
    }

    @PostMapping("/render/deployments/{deployId}/rollback")
    public ResponseEntity<ApiResponse<RenderDeploymentResponse>> rollbackRender(
            @PathVariable Long projectId, @PathVariable String deployId) {

        return ResponseEntity.ok(
                ApiResponse.success("Rollback started on Render",
                        renderService.rollbackToDeployment(projectId, deployId)));
    }

    @GetMapping("/render/logs")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getRenderLogs(
            @PathVariable Long projectId,
            @RequestParam(required = false) String type) {

        return ResponseEntity.ok(
                ApiResponse.success("Render logs retrieved",
                        renderService.getLogs(projectId, type)));
    }
}