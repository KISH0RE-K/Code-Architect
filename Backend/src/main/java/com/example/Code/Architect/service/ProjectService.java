package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.ProjectConfigRequestDTO;
import com.example.Code.Architect.dto.request.ProjectRequestDTO;
import com.example.Code.Architect.dto.response.GenerationProgressDTO;
import com.example.Code.Architect.dto.response.GenerationResponseDTO;
import com.example.Code.Architect.dto.response.ProjectConfigResponseDTO;
import com.example.Code.Architect.dto.response.ProjectResponseDTO;

import java.util.List;

public interface ProjectService {
    ProjectResponseDTO createProject(ProjectRequestDTO request);
    List<ProjectResponseDTO> getAllProjects();
    ProjectResponseDTO getProjectById(Long id);
    ProjectResponseDTO duplicateProject(Long id);
    ProjectResponseDTO updateProject(Long id, ProjectRequestDTO request);
    void deleteProject(Long id);
    List<ProjectResponseDTO> getTrash();
    ProjectResponseDTO restoreProject(Long id);
    void permanentlyDeleteProject(Long id);
    int purgeExpiredTrash();
    ProjectConfigResponseDTO saveConfig(Long projectId, ProjectConfigRequestDTO request);
    ProjectConfigResponseDTO getConfig(Long projectId);
    GenerationResponseDTO generateCode(Long projectId);
    GenerationProgressDTO getGenerationProgress(Long projectId);
    boolean isNameAvailable(String name, Long excludeId);
}
