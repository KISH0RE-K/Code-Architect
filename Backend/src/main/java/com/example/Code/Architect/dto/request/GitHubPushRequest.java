package com.example.Code.Architect.dto.request;

public class GitHubPushRequest {

    private boolean privateRepository = true;
    private String branchName;
    private String commitMessage = "Project update from Code Architect";
    // When true (and the repository exists), push to a new branch and open a pull request.
    private boolean createPullRequest;
    private String pullRequestTitle;

    public boolean isCreatePullRequest() {
        return createPullRequest;
    }

    public void setCreatePullRequest(boolean createPullRequest) {
        this.createPullRequest = createPullRequest;
    }

    public String getPullRequestTitle() {
        return pullRequestTitle;
    }

    public void setPullRequestTitle(String pullRequestTitle) {
        this.pullRequestTitle = pullRequestTitle;
    }

    public GitHubPushRequest() {
    }

    public boolean isPrivateRepository() {
        return privateRepository;
    }

    public void setPrivateRepository(boolean privateRepository) {
        this.privateRepository = privateRepository;
    }

    public String getBranchName() {
        return branchName;
    }

    public void setBranchName(String branchName) {
        this.branchName = branchName;
    }

    public String getCommitMessage() {
        return commitMessage;
    }

    public void setCommitMessage(String commitMessage) {
        this.commitMessage = commitMessage;
    }
}