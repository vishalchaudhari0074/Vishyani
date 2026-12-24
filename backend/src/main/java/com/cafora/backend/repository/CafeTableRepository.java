package com.cafora.backend.repository;

import com.cafora.backend.entity.CafeTableEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CafeTableRepository extends JpaRepository<CafeTableEntity, UUID> {
    List<CafeTableEntity> findByCafeIdAndArchivedAtIsNullOrderByTableNumberAsc(UUID cafeId);
    Optional<CafeTableEntity> findByIdAndCafeIdAndArchivedAtIsNull(UUID id, UUID cafeId);
    long countByCafeIdAndArchivedAtIsNull(UUID cafeId);
    boolean existsByCafeIdAndTableNumberAndArchivedAtIsNull(UUID cafeId, int tableNumber);
    boolean existsByCafeIdAndTableNumberAndArchivedAtIsNullAndIdNot(UUID cafeId, int tableNumber, UUID id);
}
