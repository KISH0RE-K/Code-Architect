
package com.example.Code.Architect.dto.response;

public record GitHubBranchResponse(
        String name,
        String commitSha,
        boolean protectedBranch,
        boolean defaultBranch
) {
}
