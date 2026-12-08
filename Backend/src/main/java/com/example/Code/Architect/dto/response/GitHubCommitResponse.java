
package com.example.Code.Architect.dto.response;

public record GitHubCommitResponse(
        String sha,
        String message,
        String author,
        String date,
        String htmlUrl
) {
}
