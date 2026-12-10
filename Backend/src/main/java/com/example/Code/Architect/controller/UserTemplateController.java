package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.service.UserTemplateService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/templates")
public class UserTemplateController {

    private final UserTemplateService templateService;

    public UserTemplateController(UserTemplateService templateService) {
        this.templateService = templateService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> list() {
        return ResponseEntity.ok(ApiResponse.success("Templates retrieved", templateService.list()));
    }

    @PostMapping("/from-project/{projectId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> saveFromProject(
            @PathVariable Long projectId,
            @RequestBody(required = false) Map<String, String> body) {
        String name = body == null ? null : body.get("name");
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Template saved", templateService.saveFromProject(projectId, name)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        templateService.delete(id);
        return ResponseEntity.ok(ApiResponse.success("Template deleted", null));
    }
}