package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.entity.ProjectActivityLog;
import com.example.Code.Architect.service.ProjectActivityLogService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/logs")
public class ProjectActivityLogController {

    private final ProjectActivityLogService projectActivityLogService;

    public ProjectActivityLogController(
            ProjectActivityLogService projectActivityLogService) {
        this.projectActivityLogService = projectActivityLogService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<ProjectActivityLog>>> getProjectLogs(
            @PathVariable Long projectId) {

        List<ProjectActivityLog> logs =
                projectActivityLogService.getProjectLogs(projectId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Project activity logs retrieved successfully",
                        logs
                )
        );
    }
}