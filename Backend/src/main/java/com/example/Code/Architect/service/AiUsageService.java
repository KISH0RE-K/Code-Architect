package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.AiUsage;
import com.example.Code.Architect.repository.AiUsageRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Tracks AI usage per user and enforces two limits on user-initiated AI requests:
 * a per-minute burst limit (always) and a daily request cap (only while the
 * shared server Gemini key is used; users with their own key are not capped).
 */
@Service
public class AiUsageService {

    private final AiUsageRepository repository;
    private final CurrentUserProvider currentUserProvider;
    private final int perMinuteLimit;
    private final int dailyLimit;
    private final Map<Long, Deque<Long>> recent = new ConcurrentHashMap<>();

    public AiUsageService(
            AiUsageRepository repository,
            CurrentUserProvider currentUserProvider,
            @Value("${codearchitect.ai.per-minute-limit:10}") int perMinuteLimit,
            @Value("${codearchitect.ai.daily-request-limit:100}") int dailyLimit) {
        this.repository = repository;
        this.currentUserProvider = currentUserProvider;
        this.perMinuteLimit = perMinuteLimit;
        this.dailyLimit = dailyLimit;
    }

    // shortcut: synchronized + in-memory burst window assume one backend instance; move to Redis when scaling out.
    public synchronized void beforeRequest(boolean usingServerKey) {
        Long userId = currentUserIdOrNull();
        if (userId == null) return;

        long now = System.currentTimeMillis();
        Deque<Long> window = recent.computeIfAbsent(userId, id -> new ArrayDeque<>());
        while (!window.isEmpty() && now - window.peekFirst() > 60_000) window.pollFirst();
        if (window.size() >= perMinuteLimit) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "ERR_AI_RATE_LIMIT:You're sending AI requests too quickly. Please wait a minute and try again.");
        }

        AiUsage today = today(userId);
        if (usingServerKey && today.getRequests() >= dailyLimit) {
            // The client turns this into the "add your own Gemini key" dialog.
            throw new com.example.Code.Architect.exception.AiLimitException(
                    com.example.Code.Architect.exception.AiLimitException.Kind.API_QUOTA,
                    "You've used today's " + dailyLimit + " free AI requests. "
                            + "Add your own Gemini API key to keep going without a daily cap.");
        }

        window.addLast(now);
        today.setRequests(today.getRequests() + 1);
        repository.save(today);
    }

    public synchronized void recordTokens(long tokens) {
        Long userId = currentUserIdOrNull();
        if (userId == null || tokens <= 0) return;
        AiUsage today = today(userId);
        today.setTokens(today.getTokens() + tokens);
        repository.save(today);
    }

    public Map<String, Object> summary(boolean usingServerKey) {
        Long userId = currentUserProvider.getCurrentUserId();
        LocalDate from = LocalDate.now(ZoneOffset.UTC).minusDays(29);
        List<AiUsage> rows = repository.findByUserIdAndDayGreaterThanEqualOrderByDayAsc(userId, from);
        AiUsage today = rows.stream()
                .filter(row -> row.getDay().equals(LocalDate.now(ZoneOffset.UTC)))
                .findFirst().orElse(null);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("todayRequests", today == null ? 0 : today.getRequests());
        body.put("todayTokens", today == null ? 0 : today.getTokens());
        body.put("dailyLimit", usingServerKey ? dailyLimit : null);
        body.put("perMinuteLimit", perMinuteLimit);
        body.put("usingOwnKey", !usingServerKey);
        body.put("history", rows.stream().map(row -> Map.of(
                "day", row.getDay().toString(),
                "requests", row.getRequests(),
                "tokens", row.getTokens())).toList());
        return body;
    }

    private AiUsage today(Long userId) {
        LocalDate day = LocalDate.now(ZoneOffset.UTC);
        return repository.findByUserIdAndDay(userId, day).orElseGet(() -> {
            AiUsage usage = new AiUsage();
            usage.setUserId(userId);
            usage.setDay(day);
            return usage;
        });
    }

    private Long currentUserIdOrNull() {
        try {
            return currentUserProvider.getCurrentUserId();
        } catch (RuntimeException ex) {
            return null; // tests / background work
        }
    }
    public synchronized void resetRateLimitWindow(Long userId) {
    if (userId != null) {
        recent.remove(userId);
    }
}
}
