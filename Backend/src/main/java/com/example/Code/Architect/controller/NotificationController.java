
package com.example.Code.Architect.controller;

import com.example.Code.Architect.dto.response.ApiResponse;
import com.example.Code.Architect.entity.Notification;
import com.example.Code.Architect.service.NotificationService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(
            NotificationService notificationService) {

        this.notificationService = notificationService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Notification>>>
    getNotifications() {

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Notifications retrieved successfully",
                        notificationService.getMyNotifications()
                )
        );
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>>
    markAsRead(@PathVariable Long id) {

        notificationService.markAsRead(id);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Notification marked as read",
                        null
                )
        );
    }

    @PutMapping("/read-all")
    public ResponseEntity<ApiResponse<Void>>
    markAllAsRead() {

        notificationService.markAllAsRead();

        return ResponseEntity.ok(
                ApiResponse.success(
                        "All notifications marked as read",
                        null
                )
        );
    }

    // Delete individual notification
    @DeleteMapping("/{id}")
public ResponseEntity<ApiResponse<Void>> deleteNotification(
        @PathVariable Long id) {

    notificationService.deleteNotification(id);

    return ResponseEntity.ok(
            ApiResponse.success(
                    "Notification deleted successfully",
                    null
            )
    );
}

    // Clear all notifications
    @DeleteMapping
    public ResponseEntity<ApiResponse<Void>>
    clearAllNotifications() {

        notificationService.clearAllNotifications();

        return ResponseEntity.ok(
                ApiResponse.success(
                        "All notifications deleted successfully",
                        null
                )
        );
    }
}
