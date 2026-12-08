
package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotBlank;

public record GitHubDefaultBranchRequest(
        @NotBlank(message = "Branch name is required")
        String branchName
) {
}
