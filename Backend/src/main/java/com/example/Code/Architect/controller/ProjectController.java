package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.ProjectConfigRequestDTO;
import com.example.Code.Architect.dto.request.ProjectRequestDTO;
import com.example.Code.Architect.dto.request.PromptAnalysisRequestDTO;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.GenerationProgressDTO;
import com.example.Code.Architect.dto.response.GenerationResponseDTO;
import com.example.Code.Architect.dto.response.ProjectConfigResponseDTO;
import com.example.Code.Architect.dto.response.ProjectResponseDTO;
import com.example.Code.Architect.dto.response.PromptAnalysisResponseDTO;
import com.example.Code.Architect.service.GeminiCodeService;
import com.example.Code.Architect.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {

    private final ProjectService projectService;
    private final GeminiCodeService geminiCodeService;

    public ProjectController(
            ProjectService projectService,
            GeminiCodeService geminiCodeService) {
        this.projectService = projectService;
        this.geminiCodeService = geminiCodeService;
    }

    @PostMapping("/analyze-prompt")
    public ResponseEntity<ApiResponse<PromptAnalysisResponseDTO>> analyzePrompt(
            @Valid @RequestBody PromptAnalysisRequestDTO request) {

        PromptAnalysisResponseDTO response =
                geminiCodeService.analyzePrompt(request.getPrompt());

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project prompt analyzed successfully",
                        response
                )
        );
    }

    @GetMapping("/name-available")
    public ResponseEntity<ApiResponse<java.util.Map<String, Object>>> isNameAvailable(
            @RequestParam String name,
            @RequestParam(required = false) Long excludeId) {

        boolean available = projectService.isNameAvailable(name, excludeId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        available
                                ? "Project name is available"
                                : "Project name already exists",
                        java.util.Map.of("available", available)
                )
        );
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ProjectResponseDTO>> createProject(
            @Valid @RequestBody ProjectRequestDTO request) {

        ProjectResponseDTO response =
                projectService.createProject(request);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        "Project created successfully",
                        response
                ));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<ProjectResponseDTO>>> getAllProjects() {

        List<ProjectResponseDTO> response =
                projectService.getAllProjects();

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Projects retrieved successfully",
                        response
                )
        );
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ProjectResponseDTO>> getProjectById(
            @PathVariable Long id) {

        ProjectResponseDTO response =
                projectService.getProjectById(id);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project retrieved successfully",
                        response
                )
        );
    }

    @PostMapping("/{id}/duplicate")
    public ResponseEntity<ApiResponse<ProjectResponseDTO>> duplicateProject(
            @PathVariable Long id) {

        ProjectResponseDTO response = projectService.duplicateProject(id);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        "Project duplicated successfully",
                        response
                ));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ProjectResponseDTO>> updateProject(
            @PathVariable Long id,
            @Valid @RequestBody ProjectRequestDTO request) {

        ProjectResponseDTO response =
                projectService.updateProject(id, request);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project updated successfully",
                        response
                )
        );
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteProject(
            @PathVariable Long id) {

        projectService.deleteProject(id);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project deleted successfully",
                        null
                )
        );
    }

    @PostMapping("/{id}/config")
    public ResponseEntity<ApiResponse<ProjectConfigResponseDTO>> saveConfig(
            @PathVariable Long id,
            @Valid @RequestBody ProjectConfigRequestDTO request) {

        ProjectConfigResponseDTO response =
                projectService.saveConfig(id, request);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Configuration saved successfully",
                        response
                )
        );
    }

    @GetMapping("/{id}/config")
    public ResponseEntity<ApiResponse<ProjectConfigResponseDTO>> getConfig(
            @PathVariable Long id) {

        ProjectConfigResponseDTO response =
                projectService.getConfig(id);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Configuration retrieved successfully",
                        response
                )
        );
    }

    @GetMapping("/{id}/generation-progress")
    public ResponseEntity<ApiResponse<GenerationProgressDTO>> getGenerationProgress(
            @PathVariable Long id) {

        GenerationProgressDTO response =
                projectService.getGenerationProgress(id);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Generation progress retrieved successfully",
                        response
                )
        );
    }

    @PostMapping("/{id}/generate")
    public ResponseEntity<ApiResponse<GenerationResponseDTO>> generateCode(
            @PathVariable Long id) {

        GenerationResponseDTO response =
                projectService.generateCode(id);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Code generation completed successfully",
                        response
                )
        );
    }
}
