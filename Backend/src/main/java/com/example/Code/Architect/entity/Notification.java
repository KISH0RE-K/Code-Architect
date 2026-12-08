
package com.example.Code.Architect.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "notifications")
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    private Long userId;

    private Long projectId;

    private String projectName;

    private String title;

    @Column(length = 2000)
    private String message;

    @Column(name = "is_read", nullable = false)
    private boolean read = false;

    private Instant createdAt = Instant.now();

    public Notification() {
    }

    public Notification(
            Long userId,
            Long projectId,
            String projectName,
            String title,
            String message) {

        this.userId = userId;
        this.projectId = projectId;
        this.projectName = projectName;
        this.title = title;
        this.message = message;
        this.read = false;
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getProjectId() {
        return projectId;
    }

    public String getProjectName() {
        return projectName;
    }

    public String getTitle() {
        return title;
    }

    public String getMessage() {
        return message;
    }

    public boolean isRead() {
        return read;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setRead(boolean read) {
        this.read = read;
    }
}
