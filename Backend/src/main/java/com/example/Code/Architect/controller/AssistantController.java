package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.AssistantChatRequestDTO;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.AssistantChatResponseDTO;
import com.example.Code.Architect.service.AssistantService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/assistant")
public class AssistantController {

    private final AssistantService assistantService;

    public AssistantController(AssistantService assistantService) {
        this.assistantService = assistantService;
    }

    @PostMapping("/chat")
    public ResponseEntity<ApiResponse<AssistantChatResponseDTO>> chat(
            @PathVariable Long projectId,
            @Valid @RequestBody AssistantChatRequestDTO request) {

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Assistant replied successfully",
                        assistantService.chat(projectId, request)));
    }
}
