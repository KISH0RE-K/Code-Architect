package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.service.ProjectEnvVarService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/env")
public class ProjectEnvVarController {

    private final ProjectEnvVarService envVarService;

    public ProjectEnvVarController(ProjectEnvVarService envVarService) {
        this.envVarService = envVarService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> list(@PathVariable Long projectId) {
        return ResponseEntity.ok(ApiResponse.success("Variables retrieved", envVarService.list(projectId)));
    }

    @GetMapping("/{id}/reveal")
    public ResponseEntity<ApiResponse<Map<String, String>>> reveal(
            @PathVariable Long projectId, @PathVariable Long id) {
        String value = envVarService.reveal(projectId, id);
        return ResponseEntity.ok(ApiResponse.success("Variable revealed", Map.of("value", value == null ? "" : value)));
    }

    @PutMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> save(
            @PathVariable Long projectId, @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(ApiResponse.success("Variable saved",
                envVarService.save(projectId, body.get("key"), body.get("value"), body.get("target"))));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> delete(
            @PathVariable Long projectId, @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success("Variable deleted", envVarService.delete(projectId, id)));
    }
}