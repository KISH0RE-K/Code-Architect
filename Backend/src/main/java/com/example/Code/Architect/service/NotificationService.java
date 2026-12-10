
package com.example.Code.Architect.service;

import com.example.Code.Architect.entity.Notification;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.repository.NotificationRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final ProjectRepository projectRepository;
    private final CurrentUserProvider currentUserProvider;

    public NotificationService(
            NotificationRepository notificationRepository,
            ProjectRepository projectRepository,
            CurrentUserProvider currentUserProvider) {

        this.notificationRepository = notificationRepository;
        this.projectRepository = projectRepository;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public void log(Long projectId, String title, String message) {

        Long userId = currentUserProvider.getCurrentUserId();

        String projectName = null;

        if (projectId != null) {
            projectName = projectRepository
                    .findReadableById(projectId, userId)
                    .map(Project::getName)
                    .orElse(null);
        }

        notificationRepository.save(
                new Notification(
                        userId,
                        projectId,
                        projectName,
                        title,
                        message
                )
        );
    }

    /** Notification for a specific user (e.g. the invitee), not the current user. */
    @Transactional
    public void notifyUser(Long userId, Long projectId, String projectName, String title, String message) {
        if (userId == null) return;
        notificationRepository.save(
                new Notification(userId, projectId, projectName, title, message)
        );
    }

    @Transactional
    public void deleteForProject(Long projectId) {
        notificationRepository.deleteByProjectId(projectId);
    }

    public List<Notification> getMyNotifications() {

        Long userId = currentUserProvider.getCurrentUserId();

        return notificationRepository
                .findTop100ByUserIdOrderByCreatedAtDesc(userId);
    }

    @Transactional
    public void markAsRead(Long notificationId) {

        Long userId = currentUserProvider.getCurrentUserId();

        Notification notification = notificationRepository
                .findByIdAndUserId(notificationId, userId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Notification not found"
                        )
                );

        notification.setRead(true);
    }

    @Transactional
    public void markAllAsRead() {

        Long userId = currentUserProvider.getCurrentUserId();

        List<Notification> unread =
                notificationRepository.findByUserIdAndReadFalse(userId);

        unread.forEach(item -> item.setRead(true));
    }

    // Delete an individual notification
    @Transactional
    public void deleteNotification(Long notificationId) {

        Long userId = currentUserProvider.getCurrentUserId();

        Notification notification = notificationRepository
                .findByIdAndUserId(notificationId, userId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Notification not found"
                        )
                );

        notificationRepository.delete(notification);
    }

    // Clear all notifications for the logged-in user
    @Transactional
    public void clearAllNotifications() {

        Long userId = currentUserProvider.getCurrentUserId();

        notificationRepository.deleteByUserId(userId);
    }
}
