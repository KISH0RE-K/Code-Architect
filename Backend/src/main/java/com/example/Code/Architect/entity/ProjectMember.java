package com.example.Code.Architect.entity;

import jakarta.persistence.*;

import java.time.Instant;

/** A collaborator on someone else's project. The owner is Project.userId, never a member row. */
@Entity
@Table(name = "project_members", uniqueConstraints = @UniqueConstraint(columnNames = {"project_id", "user_id"}))
public class ProjectMember {

    public static final String EDITOR = "EDITOR";
    public static final String VIEWER = "VIEWER";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 10)
    private String role = VIEWER;

    private Instant createdAt = Instant.now();

    public static final String PENDING = "PENDING";
    public static final String ACCEPTED = "ACCEPTED";

    // Existing rows default to ACCEPTED so current shares keep working.
    @Column(nullable = false, length = 10, columnDefinition = "varchar(10) not null default 'ACCEPTED'")
    private String status = ACCEPTED;

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public Instant getCreatedAt() { return createdAt; }
    @Column(name = "edit_requested", nullable = false, columnDefinition = "boolean not null default false")
    private boolean editRequested = false;

    public boolean isEditRequested() { return editRequested; }
    public void setEditRequested(boolean editRequested) { this.editRequested = editRequested; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
