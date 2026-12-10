
package com.example.Code.Architect.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "project_activity_logs")
public class ProjectActivityLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long projectId;

    @Column(nullable = false, length = 500)
    private String filePath;

    @Column(nullable = false, length = 50)
    private String action;

    @Column(nullable = false, length = 30)
    private String source;

    private Long actorUserId;

    @Column(length = 1000)
    private String message;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "historical_key", unique = true, length = 120)
    private String historicalKey;

    public ProjectActivityLog() {
    }

    // Existing constructor used by live logging
    public ProjectActivityLog(
            Long projectId,
            String filePath,
            String action,
            String source,
            Long actorUserId,
            String message) {

        this.projectId = projectId;
        this.filePath = filePath;
        this.action = action;
        this.source = source;
        this.actorUserId = actorUserId;
        this.message = message;
        this.createdAt = Instant.now();
    }

    // Constructor used by historical migration
    public ProjectActivityLog(
            Long projectId,
            String filePath,
            String action,
            String source,
            Long actorUserId,
            String message,
            Instant createdAt,
            String historicalKey) {

        this.projectId = projectId;
        this.filePath = filePath;
        this.action = action;
        this.source = source;
        this.actorUserId = actorUserId;
        this.message = message;
        this.createdAt = createdAt;
        this.historicalKey = historicalKey;
    }

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public String getFilePath() { return filePath; }
    public String getAction() { return action; }
    public String getSource() { return source; }
    public Long getActorUserId() { return actorUserId; }
    public String getMessage() { return message; }
    public Instant getCreatedAt() { return createdAt; }
    public String getHistoricalKey() { return historicalKey; }

    // Filled when logs are listed; not stored.
    @Transient
    private String actorName;

    public String getActorName() { return actorName; }
    public void setActorName(String actorName) { this.actorName = actorName; }
}
