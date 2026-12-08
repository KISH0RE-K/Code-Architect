package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotBlank;

public class ProjectRequestDTO {
    @NotBlank(message = "Project name is required")
    private String name;
    private String description;
    public ProjectRequestDTO() {}
    public ProjectRequestDTO(String name, String description) {
        this.name = name;
        this.description = description;
    }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}