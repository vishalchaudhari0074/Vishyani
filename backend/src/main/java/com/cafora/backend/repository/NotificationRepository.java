package com.cafora.backend.repository;

import com.cafora.backend.entity.NotificationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationRepository extends JpaRepository<NotificationEntity, UUID> {
    List<NotificationEntity> findByCafeIdOrderByCreatedAtDesc(UUID cafeId, Pageable pageable);
    long countByCafeIdAndIsReadFalse(UUID cafeId);
    Optional<NotificationEntity> findByIdAndCafeId(UUID id, UUID cafeId);
}
