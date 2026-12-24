package com.cafora.backend.repository;

import com.cafora.backend.entity.CafeSettingsEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CafeSettingsRepository extends JpaRepository<CafeSettingsEntity, UUID> {
    Optional<CafeSettingsEntity> findByCafeId(UUID cafeId);
}
