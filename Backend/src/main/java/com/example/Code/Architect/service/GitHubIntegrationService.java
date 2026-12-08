
package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.GitHubPushRequest;
import com.example.Code.Architect.dto.response.GitHubPushResponse;

public interface GitHubIntegrationService {

    GitHubPushResponse pushProjectToGitHub(
            Long projectId,
            GitHubPushRequest request
    );
}
