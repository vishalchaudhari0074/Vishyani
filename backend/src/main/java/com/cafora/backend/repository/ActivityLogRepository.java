package com.cafora.backend.repository;

import com.cafora.backend.entity.ActivityLogEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityLogRepository extends JpaRepository<ActivityLogEntity, UUID> {
    List<ActivityLogEntity> findAllByOrderByCreatedAtDesc(Pageable pageable);
    List<ActivityLogEntity> findByCafeIdOrderByCreatedAtDesc(UUID cafeId, Pageable pageable);
}
