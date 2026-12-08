package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.ProjectResponseDTO;
import com.example.Code.Architect.service.GitHubImportService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/projects/import")
public class ProjectImportController {

    private final GitHubImportService importService;

    public ProjectImportController(GitHubImportService importService) {
        this.importService = importService;
    }

    @PostMapping("/github")
    public ResponseEntity<ApiResponse<ProjectResponseDTO>> importGitHub(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(ApiResponse.success("Repository imported",
                importService.importRepository(body.get("repository"), body.get("branch"))));
    }
}
