package com.cafora.backend.controller;

import com.cafora.backend.entity.NotificationEntity;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.NotificationRepository;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/notifications")
@PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'orders')")
@Tag(name = "Cafe Notifications", description = "Persistent operational notifications previously unread by the UI")
public class NotificationController {

    private final NotificationRepository repository;

    public NotificationController(NotificationRepository repository) {
        this.repository = repository;
    }

    public record NotificationDto(
            UUID id,
            String type,
            String title,
            String message,
            Map<String, Object> metadata,
            boolean isRead,
            Instant createdAt
    ) {}

    public record NotificationsResponse(
            long unreadCount,
            List<NotificationDto> items
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public NotificationsResponse list(
            @PathVariable UUID cafeId,
            @RequestParam(defaultValue = "50") int limit
    ) {
        int safe = Math.min(Math.max(limit, 1), 100);
        long unread = repository.countByCafeIdAndIsReadFalse(cafeId);
        List<NotificationDto> items = repository.findByCafeIdOrderByCreatedAtDesc(cafeId, PageRequest.of(0, safe))
                .stream()
                .map(this::toDto)
                .toList();
        return new NotificationsResponse(unread, items);
    }

    @PatchMapping("/{notificationId}/read")
    @Transactional
    public NotificationDto markRead(@PathVariable UUID cafeId, @PathVariable UUID notificationId) {
        NotificationEntity n = repository.findByIdAndCafeId(notificationId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found."));
        n.setRead(true);
        return toDto(repository.save(n));
    }

    @PostMapping("/read-all")
    @Transactional
    public Map<String, Object> markAllRead(@PathVariable UUID cafeId) {
        List<NotificationEntity> recent = repository.findByCafeIdOrderByCreatedAtDesc(cafeId, PageRequest.of(0, 200));
        int updated = 0;
        for (NotificationEntity n : recent) {
            if (!n.isRead()) {
                n.setRead(true);
                repository.save(n);
                updated++;
            }
        }
        return Map.of("success", true, "updated", updated);
    }

    private NotificationDto toDto(NotificationEntity n) {
        return new NotificationDto(
                n.getId(),
                n.getType(),
                n.getTitle(),
                n.getMessage(),
                n.getMetadata() != null ? n.getMetadata() : Map.of(),
                n.isRead(),
                n.getCreatedAt()
        );
    }
}
