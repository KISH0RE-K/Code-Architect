package com.example.Code.Architect.dto.response;

public class TestReportDTO {

    private Long testRunId;
    private Long projectId;
    private int totalTests;
    private int passed;
    private int failed;
    private String status;
    private String failureLog;
    private String failedFile;

    public TestReportDTO() {}

    public TestReportDTO(Long testRunId, Long projectId, int totalTests, int passed, int failed,
                         String status, String failureLog, String failedFile) {
        this.testRunId = testRunId;
        this.projectId = projectId;
        this.totalTests = totalTests;
        this.passed = passed;
        this.failed = failed;
        this.status = status;
        this.failureLog = failureLog;
        this.failedFile = failedFile;
    }

    public Long getTestRunId() { return testRunId; }
    public Long getProjectId() { return projectId; }
    public int getTotalTests() { return totalTests; }
    public int getPassed() { return passed; }
    public int getFailed() { return failed; }
    public String getStatus() { return status; }
    public String getFailureLog() { return failureLog; }
    public String getFailedFile() { return failedFile; }
}