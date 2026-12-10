package com.example.Code.Architect.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "project_env_vars",
        uniqueConstraints = @UniqueConstraint(columnNames = {"project_id", "var_key", "target"}))
public class ProjectEnvVar {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "var_key", nullable = false, length = 120)
    private String varKey;

    @Column(name = "var_value_encrypted", nullable = false, columnDefinition = "TEXT")
    private String valueEncrypted;

    // FRONTEND or BACKEND
    @Column(nullable = false, length = 10)
    private String target;

    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }
    public String getVarKey() { return varKey; }
    public void setVarKey(String varKey) { this.varKey = varKey; }
    public String getValueEncrypted() { return valueEncrypted; }
    public void setValueEncrypted(String valueEncrypted) { this.valueEncrypted = valueEncrypted; }
    public String getTarget() { return target; }
    public void setTarget(String target) { this.target = target; }
    public Instant getCreatedAt() { return createdAt; }
}