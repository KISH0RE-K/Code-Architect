package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;
import com.example.Code.Architect.entity.UserTemplate;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectConfigRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.repository.UserTemplateRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class UserTemplateService {

    private static final int MAX_TEMPLATES = 50;

    private final UserTemplateRepository templateRepository;
    private final ProjectRepository projectRepository;
    private final ProjectConfigRepository configRepository;
    private final CurrentUserProvider currentUserProvider;

    public UserTemplateService(UserTemplateRepository templateRepository,
                               ProjectRepository projectRepository,
                               ProjectConfigRepository configRepository,
                               CurrentUserProvider currentUserProvider) {
        this.templateRepository = templateRepository;
        this.projectRepository = projectRepository;
        this.configRepository = configRepository;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list() {
        Long me = currentUserProvider.getCurrentUserId();
        return templateRepository.findByUserIdOrderByCreatedAtDesc(me).stream().map(this::toMap).toList();
    }

    /** Copies description + configuration of an owned project. Code is not copied. */
    @Transactional
    public Map<String, Object> saveFromProject(Long projectId, String name) {
        Long me = currentUserProvider.getCurrentUserId();
        Project project = projectRepository.findByIdAndUserId(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
        if (templateRepository.countByUserId(me) >= MAX_TEMPLATES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "You can keep at most " + MAX_TEMPLATES + " templates.");
        }

        ProjectConfig config = configRepository.findByProjectId(projectId).orElse(null);

        UserTemplate template = new UserTemplate();
        template.setUserId(me);
        String title = name == null || name.isBlank() ? project.getName() : name.trim();
        template.setName(title.length() > 120 ? title.substring(0, 120) : title);
        template.setDescription(project.getDescription());
        if (config != null) {
            template.setProjectType(config.getProjectType());
            template.setArchitecture(config.getArchitecture());
            template.setFrontend(config.getFrontendFramework());
            template.setBackend(config.getBackendFramework());
            template.setDatabaseType(config.getDatabaseType());
        }
        return toMap(templateRepository.save(template));
    }

    @Transactional
    public void delete(Long id) {
        Long me = currentUserProvider.getCurrentUserId();
        UserTemplate template = templateRepository.findByIdAndUserId(id, me)
                .orElseThrow(() -> new ResourceNotFoundException("Template not found with id: " + id));
        templateRepository.delete(template);
    }

    private Map<String, Object> toMap(UserTemplate template) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", template.getId());
        row.put("name", template.getName());
        row.put("description", template.getDescription());
        row.put("features", template.getFeatures() == null || template.getFeatures().isBlank()
                ? List.of() : Arrays.asList(template.getFeatures().split("\n")));
        row.put("projectType", template.getProjectType());
        row.put("architecture", template.getArchitecture());
        row.put("frontendFramework", template.getFrontend());
        row.put("backendFramework", template.getBackend());
        row.put("databaseType", template.getDatabaseType());
        return row;
    }
}