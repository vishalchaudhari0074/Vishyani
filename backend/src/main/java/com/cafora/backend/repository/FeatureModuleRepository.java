package com.cafora.backend.repository;

import com.cafora.backend.entity.FeatureModuleEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeatureModuleRepository extends JpaRepository<FeatureModuleEntity, String> {
    List<FeatureModuleEntity> findAllByOrderBySortOrderAsc();
}
