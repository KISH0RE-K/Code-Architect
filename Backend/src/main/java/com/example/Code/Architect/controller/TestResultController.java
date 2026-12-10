package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.entity.TestRun;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.repository.TestRunRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/tests")
public class TestResultController {

    private final TestRunRepository testRunRepository;
    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;

    public TestResultController(TestRunRepository testRunRepository,
                                ProjectRepository projectRepository,
                                CurrentUserProvider currentUserProvider) {
        this.testRunRepository = testRunRepository;
        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
    }

    /** Newest test run; any collaborator with access may read it. Data is null when none exists. */
    @GetMapping("/latest")
    public ResponseEntity<ApiResponse<Map<String, Object>>> latest(@PathVariable Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        projectRepository.findReadableById(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));

        TestRun run = testRunRepository.findFirstByProjectIdOrderByCreatedAtDesc(projectId).orElse(null);
        if (run == null) {
            return ResponseEntity.ok(ApiResponse.success("No test runs yet", null));
        }

        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", run.getId());
        row.put("status", run.getStatus());
        row.put("totalTests", run.getTotalTests());
        row.put("passedTests", run.getPassedTests());
        row.put("failedTests", run.getFailedTests());
        row.put("executionLog", run.getExecutionLog());
        row.put("createdAt", run.getCreatedAt() == null ? null : run.getCreatedAt().toString());
        return ResponseEntity.ok(ApiResponse.success("Latest test run", row));
    }
}