package com.example.Code.Architect.service;

import com.example.Code.Architect.constants.ProjectStatus;
import com.example.Code.Architect.dto.request.CombinedDeployRequest;
import com.example.Code.Architect.dto.request.RenderDeployRequest;
import com.example.Code.Architect.dto.request.VercelDeployRequest;
import com.example.Code.Architect.dto.response.CombinedDeploymentResponse;
import com.example.Code.Architect.dto.response.RenderDeploymentResponse;
import com.example.Code.Architect.dto.response.VercelDeploymentResponse;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Service
public class DeploymentOrchestrationService {

    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;
    private final VercelIntegrationService vercelService;
    private final RenderIntegrationService renderService;
    private final ExecutorService executor = Executors.newFixedThreadPool(4);

    public DeploymentOrchestrationService(
            ProjectRepository projectRepository,
            CurrentUserProvider currentUserProvider,
            VercelIntegrationService vercelService,
            RenderIntegrationService renderService) {
        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
        this.vercelService = vercelService;
        this.renderService = renderService;
    }

    @PreDestroy
    public void shutdownExecutor() {
        executor.shutdown();
    }

    public CombinedDeploymentResponse deployBoth(Long projectId, CombinedDeployRequest request) {
        Long userId = currentUserProvider.getCurrentUserId();

        Project project = projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));

        if (!hasText(project.getGithubUrl())
                || !ProjectStatus.GITHUB_PUSHED.equals(project.getGithubStatus())) {
            throw new IllegalStateException(
                    "Push the latest project files to GitHub before deploying.");
        }

        String initialRenderUrl = project.getRenderLiveUrl();
        String initialVercelUrl = project.getLiveUrl();

        VercelDeployRequest vercelReq = new VercelDeployRequest(
                request == null ? null : request.getProjectName(),
                request == null || request.isProduction());

        RenderDeployRequest renderReq = new RenderDeployRequest();
        if (request != null) {
            renderReq.setServiceName(request.getServiceName());
            renderReq.setDbUrl(request.getDbUrl());
            renderReq.setDbUsername(request.getDbUsername());
            renderReq.setDbPassword(request.getDbPassword());
        }

        CompletableFuture<SideResult<VercelDeploymentResponse>> vercelFuture =
                CompletableFuture.supplyAsync(() -> {
                    try {
                        VercelDeploymentResponse res = vercelService.deployForUser(
                                userId, projectId, vercelReq, initialRenderUrl);
                        return SideResult.ok(res);
                    } catch (Exception ex) {
                        return SideResult.fail(messageOf(ex, "Vercel deployment failed."));
                    }
                }, executor);

        CompletableFuture<SideResult<RenderDeploymentResponse>> renderFuture =
                CompletableFuture.supplyAsync(() -> {
                    try {
                        RenderDeploymentResponse res = renderService.deployForUser(
                                userId, projectId, renderReq, initialVercelUrl);
                        return SideResult.ok(res);
                    } catch (Exception ex) {
                        return SideResult.fail(messageOf(ex, "Render deployment failed."));
                    }
                }, executor);

        CompletableFuture.allOf(vercelFuture, renderFuture).join();

        SideResult<VercelDeploymentResponse> vercelResult = vercelFuture.join();
        SideResult<RenderDeploymentResponse> renderResult = renderFuture.join();

        // First deploy: if Render just minted a brand-new URL, push VITE_API_URL into Vercel.
        String discoveredRenderUrl = renderResult.success && renderResult.data != null
                ? renderResult.data.getDeploymentUrl()
                : null;
        if (!hasText(initialRenderUrl) && vercelResult.success && hasText(discoveredRenderUrl)) {
            try {
                VercelDeploymentResponse updated = vercelService.upsertBackendUrlAndRedeploy(
                        userId, projectId, vercelReq, discoveredRenderUrl);
                vercelResult = SideResult.ok(updated);
            } catch (Exception ignored) {
                // Initial Vercel deployment already succeeded; keep its result intact.
            }
        }

        // If Vercel returned a live alias/URL and Render service exists, sync FRONTEND_URL cleanly.
        String discoveredVercelUrl = vercelResult.success && vercelResult.data != null
                ? vercelResult.data.getDeploymentUrl()
                : initialVercelUrl;
        if (!hasText(initialVercelUrl)
                && renderResult.success
                && renderResult.data != null
                && hasText(discoveredVercelUrl)) {
            try {
                renderService.syncFrontendUrl(userId, renderResult.data.getServiceId(), discoveredVercelUrl);
            } catch (Exception ignored) {
                // Non-fatal; Render deploy already started.
            }
        }

        CombinedDeploymentResponse combined = new CombinedDeploymentResponse();
        combined.setVercelSuccess(vercelResult.success);
        combined.setVercelError(vercelResult.error);
        combined.setVercel(vercelResult.data);
        combined.setRenderSuccess(renderResult.success);
        combined.setRenderError(renderResult.error);
        combined.setRender(renderResult.data);
        return combined;
    }

    private String messageOf(Exception ex, String fallback) {
        Throwable cur = ex;
        while (cur.getCause() != null && cur.getCause() != cur) {
            cur = cur.getCause();
        }
        String msg = ex.getMessage() != null ? ex.getMessage() : cur.getMessage();
        return hasText(msg) ? msg : fallback;
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private record SideResult<T>(boolean success, T data, String error) {
        static <T> SideResult<T> ok(T data) { return new SideResult<>(true, data, null); }
        static <T> SideResult<T> fail(String error) { return new SideResult<>(false, null, error); }
    }
}