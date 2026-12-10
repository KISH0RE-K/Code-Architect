package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotNull;

public class FileUpdateRequestDTO {

    @NotNull(message = "File content cannot be null")
    private String content;

    private String changeSource = "MANUAL";

    // Version the client last saw. When present and stale, the save is rejected with 409.
    private String expectedVersion;

    public String getExpectedVersion() {
        return expectedVersion;
    }

    public void setExpectedVersion(String expectedVersion) {
        this.expectedVersion = expectedVersion;
    }

    public FileUpdateRequestDTO() {}

    public FileUpdateRequestDTO(String content) {
        this.content = content;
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