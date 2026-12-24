package com.cafora.backend.repository;

import com.cafora.backend.entity.CategoryEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRepository extends JpaRepository<CategoryEntity, UUID> {
    List<CategoryEntity> findByCafeIdAndArchivedAtIsNullOrderByDisplayOrderAscNameAsc(UUID cafeId);
    Optional<CategoryEntity> findByIdAndCafeIdAndArchivedAtIsNull(UUID id, UUID cafeId);
    boolean existsByCafeIdAndArchivedAtIsNullAndNameIgnoreCase(UUID cafeId, String name);
    boolean existsByCafeIdAndArchivedAtIsNullAndNameIgnoreCaseAndIdNot(UUID cafeId, String name, UUID id);
}
