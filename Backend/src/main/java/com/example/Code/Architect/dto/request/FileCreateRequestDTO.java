package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotBlank;

public class FileCreateRequestDTO {

    @NotBlank(message = "File path is required")
    private String filePath;

    private String fileType;
    private String content;
    private String changeSource = "MANUAL";

    public FileCreateRequestDTO() {}

    public String getFilePath() {
        return filePath;
    }

    public void setFilePath(String filePath) {
        this.filePath = filePath;
    }

    public String getFileType() {
        return fileType;
    }

    public void setFileType(String fileType) {
        this.fileType = fileType;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getChangeSource() {
        return changeSource;
    }

    public void setChangeSource(String changeSource) {
        this.changeSource = changeSource;
    }
}