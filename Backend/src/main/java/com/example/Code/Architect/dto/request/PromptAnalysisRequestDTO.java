
package com.example.Code.Architect.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class PromptAnalysisRequestDTO {

    @NotBlank(message = "Project prompt is required")
    @Size(
        max = 4000,
        message = "Project prompt must be at most 4000 characters"
    )
    private String prompt;

    public PromptAnalysisRequestDTO() {
    }

    public String getPrompt() {
        return prompt;
    }

    public void setPrompt(String prompt) {
        this.prompt = prompt;
    }
}
