package com.cafora.backend.repository;

import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.EntityStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CafeRepository extends JpaRepository<CafeEntity, UUID> {
    List<CafeEntity> findByFranchiseIdOrderByCreatedAtDesc(UUID franchiseId);
    Optional<CafeEntity> findByPublicCodeIgnoreCase(String publicCode);
    long countByFranchiseIdAndStatusNot(UUID franchiseId, EntityStatus status);
    long countByFranchiseIdAndStatus(UUID franchiseId, EntityStatus status);
}
