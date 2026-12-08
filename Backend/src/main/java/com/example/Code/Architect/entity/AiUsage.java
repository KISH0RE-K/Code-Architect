package com.example.Code.Architect.entity;

import jakarta.persistence.*;

import java.time.LocalDate;

/** Per-user, per-day AI usage counters. */
@Entity
@Table(name = "ai_usage", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "usage_day"}))
public class AiUsage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "usage_day", nullable = false)
    private LocalDate day;

    private int requests;

    private long tokens;

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public LocalDate getDay() { return day; }
    public void setDay(LocalDate day) { this.day = day; }
    public int getRequests() { return requests; }
    public void setRequests(int requests) { this.requests = requests; }
    public long getTokens() { return tokens; }
    public void setTokens(long tokens) { this.tokens = tokens; }
}
