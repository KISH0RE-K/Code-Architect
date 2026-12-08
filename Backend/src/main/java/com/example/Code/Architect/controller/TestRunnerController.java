package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.request.DebugFixRequestDTO;
import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.dto.response.DebugFixResponseDTO;
import com.example.Code.Architect.dto.response.TestReportDTO;
import com.example.Code.Architect.service.TestRunnerService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
public class TestRunnerController {

    private final TestRunnerService testRunnerService;

    public TestRunnerController(TestRunnerService testRunnerService) {
        this.testRunnerService = testRunnerService;
    }

    @PostMapping("/test")
    public ResponseEntity<ApiResponse<TestReportDTO>> runTests(@PathVariable Long projectId) {
        TestReportDTO report = testRunnerService.runTests(projectId);
        return ResponseEntity.ok(ApiResponse.success("Test execution completed", report));
    }

    @PostMapping({"/debug/fix", "/ai-fix"})
    public ResponseEntity<ApiResponse<DebugFixResponseDTO>> fixWithAI(
            @PathVariable Long projectId,
            @RequestBody(required = false) DebugFixRequestDTO request) {
        DebugFixRequestDTO safeRequest = request != null ? request : new DebugFixRequestDTO();
        DebugFixResponseDTO response = testRunnerService.fixWithAI(projectId, safeRequest);
        return ResponseEntity.ok(ApiResponse.success("AI patch synthesized and applied successfully", response));
    }
}