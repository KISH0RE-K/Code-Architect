package com.example.Code.Architect.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "project_pins", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "project_id"}))
public class ProjectPin {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    private Instant createdAt = Instant.now();

    public ProjectPin() {}

    public ProjectPin(Long userId, Long projectId) {
        this.userId = userId;
        this.projectId = projectId;
    }

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public Long getProjectId() { return projectId; }
    public Instant getCreatedAt() { return createdAt; }
}