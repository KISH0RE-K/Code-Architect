package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotNull;

public class FileUpdateRequestDTO {

    @NotNull(message = "File content cannot be null")
    private String content;

    public FileUpdateRequestDTO() {}

    public FileUpdateRequestDTO(String content) {
        this.content = content;
    }

    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
}