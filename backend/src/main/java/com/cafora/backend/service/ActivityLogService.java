package com.cafora.backend.service;

import com.cafora.backend.dto.ActivityLogDto;
import com.cafora.backend.entity.ActivityLogEntity;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.repository.ActivityLogRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ActivityLogService {

    private final ActivityLogRepository repository;

    public ActivityLogService(ActivityLogRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public void record(
            UUID actorUserId,
            String actorEmail,
            AppRole actorRole,
            UUID franchiseId,
            UUID cafeId,
            String action,
            String entityType,
            String entityId,
            Map<String, Object> details
    ) {
        ActivityLogEntity log = new ActivityLogEntity();
        log.setActorUserId(actorUserId);
        log.setActorEmail(actorEmail);
        log.setActorRole(actorRole);
        log.setFranchiseId(franchiseId);
        log.setCafeId(cafeId);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setDetails(details != null ? details : Map.of());
        repository.save(log);
    }

    @Transactional(readOnly = true)
    public List<ActivityLogDto> listPlatformLogs(int limit) {
        int safe = Math.min(Math.max(limit, 1), 200);
        return repository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, safe))
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ActivityLogDto> listCafeLogs(UUID cafeId, int limit) {
        int safe = Math.min(Math.max(limit, 1), 200);
        return repository.findByCafeIdOrderByCreatedAtDesc(cafeId, PageRequest.of(0, safe))
                .stream()
                .map(this::toDto)
                .toList();
    }

    private ActivityLogDto toDto(ActivityLogEntity e) {
        return new ActivityLogDto(
                e.getId(),
                e.getActorEmail(),
                e.getActorRole() != null ? e.getActorRole().name() : null,
                e.getFranchiseId(),
                e.getCafeId(),
                e.getAction(),
                e.getEntityType(),
                e.getEntityId(),
                e.getDetails(),
                e.getCreatedAt()
        );
    }
}
