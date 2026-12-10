package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.service.ProjectMemberService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/members")
public class ProjectMemberController {

    private final ProjectMemberService memberService;

    public ProjectMemberController(ProjectMemberService memberService) {
        this.memberService = memberService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> list(@PathVariable Long projectId) {
        return ResponseEntity.ok(ApiResponse.success("Members retrieved", memberService.list(projectId)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> invite(
            @PathVariable Long projectId, @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(ApiResponse.success("Project shared",
                memberService.invite(projectId, body.get("email"), body.get("role"))));
    }

    @PostMapping("/request-edit")
    public ResponseEntity<ApiResponse<Void>> requestEdit(@PathVariable Long projectId) {
        memberService.requestEdit(projectId);
        return ResponseEntity.ok(ApiResponse.success("Edit access requested", null));
    }

    @PostMapping("/accept")
    public ResponseEntity<ApiResponse<Void>> accept(@PathVariable Long projectId) {
        memberService.accept(projectId);
        return ResponseEntity.ok(ApiResponse.success("Invitation accepted", null));
    }

    @PostMapping("/decline")
    public ResponseEntity<ApiResponse<Void>> decline(@PathVariable Long projectId) {
        memberService.decline(projectId);
        return ResponseEntity.ok(ApiResponse.success("Invitation declined", null));
    }

    @PutMapping("/{userId}")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> changeRole(
            @PathVariable Long projectId, @PathVariable Long userId, @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(ApiResponse.success("Role updated",
                memberService.changeRole(projectId, userId, body.get("role"))));
    }

    @DeleteMapping("/{userId}")
    public ResponseEntity<ApiResponse<Void>> remove(@PathVariable Long projectId, @PathVariable Long userId) {
        memberService.remove(projectId, userId);
        return ResponseEntity.ok(ApiResponse.success("Collaborator removed", null));
    }
}
