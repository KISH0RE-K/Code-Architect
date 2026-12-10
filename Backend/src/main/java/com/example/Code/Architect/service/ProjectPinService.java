package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.ProjectPin;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectPinRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectPinService {

    private final ProjectPinRepository pinRepository;
    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;

    public ProjectPinService(ProjectPinRepository pinRepository,
                             ProjectRepository projectRepository,
                             CurrentUserProvider currentUserProvider) {
        this.pinRepository = pinRepository;
        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public void pin(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        projectRepository.findReadableById(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
        if (pinRepository.findByUserIdAndProjectId(me, projectId).isEmpty()) {
            pinRepository.save(new ProjectPin(me, projectId));
        }
    }

    @Transactional
    public void unpin(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        pinRepository.findByUserIdAndProjectId(me, projectId).ifPresent(pinRepository::delete);
    }
}