package com.cafora.backend.repository;

import com.cafora.backend.entity.PlanFeatureEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlanFeatureRepository extends JpaRepository<PlanFeatureEntity, UUID> {
    List<PlanFeatureEntity> findByModelId(UUID modelId);
    Optional<PlanFeatureEntity> findByModelIdAndModuleKey(UUID modelId, String moduleKey);
}
