package com.cafora.backend.repository;

import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FranchiseRepository extends JpaRepository<FranchiseEntity, UUID> {
    List<FranchiseEntity> findAllByOrderByCreatedAtDesc();
    long countByModelId(UUID modelId);
    long countByStatusNot(EntityStatus status);
    long countByStatus(EntityStatus status);
}
