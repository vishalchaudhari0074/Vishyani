package com.cafora.backend.repository;

import com.cafora.backend.entity.FranchiseModelEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FranchiseModelRepository extends JpaRepository<FranchiseModelEntity, UUID> {
    List<FranchiseModelEntity> findAllByOrderBySortOrderAsc();
}
