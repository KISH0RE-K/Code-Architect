
package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotBlank;

public record GitHubBranchRequest(
        @NotBlank(message = "Branch name is required")
        String branchName,

        @NotBlank(message = "Source branch is required")
        String sourceBranch
) {
}
