package com.example.Code.Architect.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "assistant_conversations", uniqueConstraints = {
        @UniqueConstraint(name = "uk_assistant_project_user", columnNames = {"project_id", "user_id"})
})
public class AssistantConversation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Lob
    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String messagesJson = "[]";

    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    public AssistantConversation() {}
    public AssistantConversation(Long projectId, Long userId) {
        this.projectId = projectId;
        this.userId = userId;
    }
    @PrePersist @PreUpdate
    public void touch() { updatedAt = Instant.now(); }
    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public Long getUserId() { return userId; }
    public String getMessagesJson() { return messagesJson; }
    public void setMessagesJson(String messagesJson) { this.messagesJson = messagesJson; }
    public Instant getUpdatedAt() { return updatedAt; }
}
