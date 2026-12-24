package com.cafora.backend.repository;

import com.cafora.backend.entity.MenuItemEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MenuItemRepository extends JpaRepository<MenuItemEntity, UUID> {
    List<MenuItemEntity> findByCafeIdAndArchivedAtIsNullOrderByCreatedAtAsc(UUID cafeId);
    List<MenuItemEntity> findByCafeIdAndArchivedAtIsNullAndIsAvailableTrueOrderByCreatedAtAsc(UUID cafeId);
    Optional<MenuItemEntity> findByIdAndCafeIdAndArchivedAtIsNull(UUID id, UUID cafeId);
    long countByCafeIdAndCategoryIdAndArchivedAtIsNull(UUID cafeId, UUID categoryId);
    boolean existsByCafeIdAndCategoryIdAndArchivedAtIsNullAndNameIgnoreCase(UUID cafeId, UUID categoryId, String name);
    boolean existsByCafeIdAndCategoryIdAndArchivedAtIsNullAndNameIgnoreCaseAndIdNot(UUID cafeId, UUID categoryId, String name, UUID id);
}
