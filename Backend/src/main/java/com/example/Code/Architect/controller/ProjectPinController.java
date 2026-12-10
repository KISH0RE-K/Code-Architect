package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.service.ProjectPinService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/pin")
public class ProjectPinController {

    private final ProjectPinService pinService;

    public ProjectPinController(ProjectPinService pinService) {
        this.pinService = pinService;
    }

    @PutMapping
    public ResponseEntity<ApiResponse<Void>> pin(@PathVariable Long projectId) {
        pinService.pin(projectId);
        return ResponseEntity.ok(ApiResponse.success("Project pinned", null));
    }

    @DeleteMapping
    public ResponseEntity<ApiResponse<Void>> unpin(@PathVariable Long projectId) {
        pinService.unpin(projectId);
        return ResponseEntity.ok(ApiResponse.success("Project unpinned", null));
    }
}