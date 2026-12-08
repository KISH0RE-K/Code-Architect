package com.example.Code.Architect.dto.request;

public class DebugFixRequestDTO {

    private Long testRunId;
    private String failedFile;
    private String stackTrace;

    public DebugFixRequestDTO() {}

    public DebugFixRequestDTO(Long testRunId, String failedFile, String stackTrace) {
        this.testRunId = testRunId;
        this.failedFile = failedFile;
        this.stackTrace = stackTrace;
    }

    public Long getTestRunId() { return testRunId; }
    public void setTestRunId(Long testRunId) { this.testRunId = testRunId; }

    public String getFailedFile() { return failedFile; }
    public void setFailedFile(String failedFile) { this.failedFile = failedFile; }

    public String getStackTrace() { return stackTrace; }
    public void setStackTrace(String stackTrace) { this.stackTrace = stackTrace; }
}