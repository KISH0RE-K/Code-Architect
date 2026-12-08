package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.AssistantChatRequestDTO;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.AssistantChatResponseDTO;
import com.example.Code.Architect.service.AssistantService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/help")
public class HelpAssistantController {

    private final AssistantService assistantService;

    public HelpAssistantController(AssistantService assistantService) {
        this.assistantService = assistantService;
    }

    @PostMapping("/assistant")
    public ResponseEntity<ApiResponse<AssistantChatResponseDTO>> chat(
            @Valid @RequestBody AssistantChatRequestDTO request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Assistant replied successfully",
                assistantService.helpChat(request)));
    }
}
