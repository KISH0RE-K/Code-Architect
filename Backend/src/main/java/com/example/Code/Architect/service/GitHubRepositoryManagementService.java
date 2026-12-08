
package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.GitHubBranchRequest;
import com.example.Code.Architect.dto.request.GitHubDefaultBranchRequest;
import com.example.Code.Architect.dto.response.GitHubBranchResponse;
import com.example.Code.Architect.dto.response.GitHubCommitResponse;

import java.util.List;

public interface GitHubRepositoryManagementService {

    List<GitHubCommitResponse> getCommitHistory(Long projectId);

    List<GitHubBranchResponse> getBranches(Long projectId);

    GitHubBranchResponse createBranch(
            Long projectId,
            GitHubBranchRequest request
    );

    void updateDefaultBranch(
            Long projectId,
            GitHubDefaultBranchRequest request
    );
}
