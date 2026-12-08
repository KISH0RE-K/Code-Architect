package com.example.Code.Architect.dto.response;

public class DebugFixResponseDTO {

    private Long testRunId;
    private String filePath;
    private String diagnosis;
    private String patchedContent;
    private String status;

    public DebugFixResponseDTO() {}

    public DebugFixResponseDTO(Long testRunId, String filePath, String diagnosis,
                               String patchedContent, String status) {
        this.testRunId = testRunId;
        this.filePath = filePath;
        this.diagnosis = diagnosis;
        this.patchedContent = patchedContent;
        this.status = status;
    }

    public Long getTestRunId() { return testRunId; }
    public String getFilePath() { return filePath; }
    public String getDiagnosis() { return diagnosis; }
    public String getPatchedContent() { return patchedContent; }
    public String getStatus() { return status; }
}