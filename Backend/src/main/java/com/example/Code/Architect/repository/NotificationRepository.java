
package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NotificationRepository
        extends JpaRepository<Notification, Long> {

    List<Notification> findTop100ByUserIdOrderByCreatedAtDesc(
            Long userId
    );

    Optional<Notification> findByIdAndUserId(
            Long id,
            Long userId
    );

    List<Notification> findByUserIdAndReadFalse(Long userId);

    void deleteByProjectId(Long projectId);

    // Delete one notification belonging to a specific user
    void deleteByIdAndUserId(Long id, Long userId);

    // Delete all notifications belonging to a specific user
    void deleteByUserId(Long userId);
}
