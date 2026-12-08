
package com.example.Code.Architect.dto.response;

public class GitHubPushResponse {

    private String repositoryUrl;
    private String branch;
    private String commitSha;
    private String message;
    private String pullRequestUrl;

    public String getPullRequestUrl() {
        return pullRequestUrl;
    }

    public void setPullRequestUrl(String pullRequestUrl) {
        this.pullRequestUrl = pullRequestUrl;
    }

    public GitHubPushResponse() {
    }

    public GitHubPushResponse(
            String repositoryUrl,
            String branch,
            String commitSha,
            String message) {
        this.repositoryUrl = repositoryUrl;
        this.branch = branch;
        this.commitSha = commitSha;
        this.message = message;
    }

    public String getRepositoryUrl() {
        return repositoryUrl;
    }

    public void setRepositoryUrl(String repositoryUrl) {
        this.repositoryUrl = repositoryUrl;
    }

    public String getBranch() {
        return branch;
    }

    public void setBranch(String branch) {
        this.branch = branch;
    }

    public String getCommitSha() {
        return commitSha;
    }

    public void setCommitSha(String commitSha) {
        this.commitSha = commitSha;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
