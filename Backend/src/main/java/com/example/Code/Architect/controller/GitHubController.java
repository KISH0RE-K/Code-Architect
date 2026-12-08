
package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.GitHubBranchRequest;
import com.example.Code.Architect.dto.request.GitHubDefaultBranchRequest;
import com.example.Code.Architect.dto.request.GitHubPushRequest;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.GitHubBranchResponse;
import com.example.Code.Architect.dto.response.GitHubCommitResponse;
import com.example.Code.Architect.dto.response.GitHubPushResponse;
import com.example.Code.Architect.service.GitHubIntegrationService;
import com.example.Code.Architect.service.GitHubRepositoryManagementService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/github")
public class GitHubController {

    private final GitHubIntegrationService gitHubIntegrationService;
    private final GitHubRepositoryManagementService repositoryService;

    public GitHubController(
            GitHubIntegrationService gitHubIntegrationService,
            GitHubRepositoryManagementService repositoryService) {

        this.gitHubIntegrationService = gitHubIntegrationService;
        this.repositoryService = repositoryService;
    }

    // Existing project push API
    @PostMapping("/push")
    public ResponseEntity<ApiResponse<GitHubPushResponse>> pushProject(
            @PathVariable Long projectId,
            @Valid @RequestBody GitHubPushRequest request) {

        GitHubPushResponse response =
                gitHubIntegrationService.pushProjectToGitHub(
                        projectId,
                        request
                );

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project pushed to GitHub successfully",
                        response
                )
        );
    }

    // Get latest 20 commits
    @GetMapping("/commits")
    public ResponseEntity<ApiResponse<List<GitHubCommitResponse>>>
    getCommitHistory(@PathVariable Long projectId) {

        List<GitHubCommitResponse> commits =
                repositoryService.getCommitHistory(projectId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Commit history retrieved successfully",
                        commits
                )
        );
    }

    // Get repository branches
    @GetMapping("/branches")
    public ResponseEntity<ApiResponse<List<GitHubBranchResponse>>>
    getBranches(@PathVariable Long projectId) {

        List<GitHubBranchResponse> branches =
                repositoryService.getBranches(projectId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Branches retrieved successfully",
                        branches
                )
        );
    }

    // Create a branch
    @PostMapping("/branches")
    public ResponseEntity<ApiResponse<GitHubBranchResponse>>
    createBranch(
            @PathVariable Long projectId,
            @Valid @RequestBody GitHubBranchRequest request) {

        GitHubBranchResponse branch =
                repositoryService.createBranch(
                        projectId,
                        request
                );

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Branch created successfully",
                        branch
                )
        );
    }

    // Change default branch
    @PutMapping("/branches/default")
    public ResponseEntity<ApiResponse<Map<String, String>>>
    updateDefaultBranch(
            @PathVariable Long projectId,
            @Valid @RequestBody GitHubDefaultBranchRequest request) {

        repositoryService.updateDefaultBranch(
                projectId,
                request
        );

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Default branch updated successfully",
                        Map.of(
                                "defaultBranch",
                                request.branchName()
                        )
                )
        );
    }
}
