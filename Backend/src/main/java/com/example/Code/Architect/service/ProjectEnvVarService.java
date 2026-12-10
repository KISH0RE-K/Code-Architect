package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.ProjectEnvVar;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectEnvVarRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CredentialEncryptionService;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** User-managed deploy variables. Values are encrypted at rest; only the owner can manage them. */
@Service
public class ProjectEnvVarService {

    private static final Pattern KEY = Pattern.compile("^[A-Za-z_][A-Za-z0-9_]{0,119}$");
    private static final Set<String> TARGETS = Set.of("FRONTEND", "BACKEND");
    private static final int MAX_VARS = 100;
    private static final int MAX_VALUE_LENGTH = 4000;
    private static final String MASK = "••••••••";

    private final ProjectEnvVarRepository repository;
    private final ProjectRepository projectRepository;
    private final CredentialEncryptionService encryption;
    private final CurrentUserProvider currentUserProvider;

    public ProjectEnvVarService(ProjectEnvVarRepository repository,
                                ProjectRepository projectRepository,
                                CredentialEncryptionService encryption,
                                CurrentUserProvider currentUserProvider) {
        this.repository = repository;
        this.projectRepository = projectRepository;
        this.encryption = encryption;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(Long projectId) {
        requireOwner(projectId);
        return repository.findByProjectIdOrderByVarKeyAsc(projectId).stream().map(this::masked).toList();
    }

    @Transactional(readOnly = true)
    public String reveal(Long projectId, Long id) {
        requireOwner(projectId);
        ProjectEnvVar row = repository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Variable not found"));
        return encryption.decrypt(row.getValueEncrypted());
    }

    @Transactional
    public List<Map<String, Object>> save(Long projectId, String key, String value, String target) {
        requireOwner(projectId);

        String cleanKey = key == null ? "" : key.trim();
        if (!KEY.matcher(cleanKey).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Key must start with a letter or underscore and contain only letters, digits and underscores.");
        }
        String cleanTarget = target == null ? "" : target.trim().toUpperCase();
        if (!TARGETS.contains(cleanTarget)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target must be FRONTEND or BACKEND.");
        }
        if (value == null || value.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Value is required.");
        }
        if (value.length() > MAX_VALUE_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Value is too long.");
        }

        ProjectEnvVar row = repository.findByProjectIdAndVarKeyAndTarget(projectId, cleanKey, cleanTarget)
                .orElse(null);
        if (row == null) {
            if (repository.countByProjectId(projectId) >= MAX_VARS) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "A project can have at most " + MAX_VARS + " variables.");
            }
            row = new ProjectEnvVar();
            row.setProjectId(projectId);
            row.setVarKey(cleanKey);
            row.setTarget(cleanTarget);
        }
        row.setValueEncrypted(encryption.encrypt(value));
        repository.save(row);
        return list(projectId);
    }

    @Transactional
    public List<Map<String, Object>> delete(Long projectId, Long id) {
        requireOwner(projectId);
        repository.findByIdAndProjectId(id, projectId).ifPresent(repository::delete);
        return list(projectId);
    }

    /** Plain values for a deploy of the given target. Callers have already verified ownership. */
    @Transactional(readOnly = true)
    public Map<String, String> resolve(Long projectId, String target) {
        Map<String, String> values = new LinkedHashMap<>();
        for (ProjectEnvVar row : repository.findByProjectIdAndTarget(projectId, target)) {
            String plain = encryption.decrypt(row.getValueEncrypted());
            if (plain != null) values.put(row.getVarKey(), plain);
        }
        return values;
    }

    private Map<String, Object> masked(ProjectEnvVar row) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", row.getId());
        map.put("key", row.getVarKey());
        map.put("value", MASK);
        map.put("target", row.getTarget());
        return map;
    }

    private void requireOwner(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        projectRepository.findByIdAndUserId(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
    }
}