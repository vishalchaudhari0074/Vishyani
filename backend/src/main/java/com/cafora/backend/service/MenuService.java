package com.cafora.backend.service;

import com.cafora.backend.dto.CategoryDtos.CategoryDto;
import com.cafora.backend.dto.CategoryDtos.CategoryUpsertRequest;
import com.cafora.backend.dto.MenuItemDtos.MenuItemDto;
import com.cafora.backend.dto.MenuItemDtos.MenuItemUpsertRequest;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CategoryEntity;
import com.cafora.backend.entity.MenuItemEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CategoryRepository;
import com.cafora.backend.repository.MenuItemRepository;
import java.math.RoundingMode;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MenuService {

    private final CafeRepository cafeRepository;
    private final CategoryRepository categoryRepository;
    private final MenuItemRepository menuItemRepository;

    public MenuService(
            CafeRepository cafeRepository,
            CategoryRepository categoryRepository,
            MenuItemRepository menuItemRepository
    ) {
        this.cafeRepository = cafeRepository;
        this.categoryRepository = categoryRepository;
        this.menuItemRepository = menuItemRepository;
    }

    @Transactional(readOnly = true)
    public List<CategoryDto> listCategories(UUID cafeId) {
        return categoryRepository.findByCafeIdAndArchivedAtIsNullOrderByDisplayOrderAscNameAsc(cafeId)
                .stream()
                .map(this::toCategoryDto)
                .toList();
    }

    @Transactional
    public CategoryDto saveCategory(UUID cafeId, UUID categoryId, CategoryUpsertRequest req) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
        String name = req.name().trim();
        String icon = req.icon() != null && !req.icon().isBlank() ? req.icon().trim() : "🍽️";
        int sortOrder = req.sortOrder() != null ? Math.max(0, req.sortOrder()) : 0;

        if (categoryId == null) {
            if (categoryRepository.existsByCafeIdAndArchivedAtIsNullAndNameIgnoreCase(cafeId, name)) {
                throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_CATEGORY", "A category named \"" + name + "\" already exists.");
            }
            CategoryEntity c = new CategoryEntity();
            c.setFranchiseId(cafe.getFranchiseId());
            c.setCafeId(cafeId);
            c.setName(name);
            c.setIcon(icon);
            c.setDisplayOrder(sortOrder);
            c.setActive(true);
            return toCategoryDto(categoryRepository.save(c));
        }

        if (categoryRepository.existsByCafeIdAndArchivedAtIsNullAndNameIgnoreCaseAndIdNot(cafeId, name, categoryId)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_CATEGORY", "A category named \"" + name + "\" already exists.");
        }
        CategoryEntity existing = categoryRepository.findByIdAndCafeIdAndArchivedAtIsNull(categoryId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found."));
        existing.setName(name);
        existing.setIcon(icon);
        existing.setDisplayOrder(sortOrder);
        return toCategoryDto(categoryRepository.save(existing));
    }

    @Transactional
    public void archiveCategory(UUID cafeId, UUID categoryId) {
        CategoryEntity existing = categoryRepository.findByIdAndCafeIdAndArchivedAtIsNull(categoryId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found."));
        long linked = menuItemRepository.countByCafeIdAndCategoryIdAndArchivedAtIsNull(cafeId, categoryId);
        if (linked > 0) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "CATEGORY_IN_USE",
                    "Cannot delete this category because " + linked + " menu item(s) belong to it."
            );
        }
        existing.setArchivedAt(Instant.now());
        existing.setActive(false);
        categoryRepository.save(existing);
    }

    @Transactional(readOnly = true)
    public List<MenuItemDto> listMenuItems(UUID cafeId) {
        return menuItemRepository.findByCafeIdAndArchivedAtIsNullOrderByCreatedAtAsc(cafeId)
                .stream()
                .map(this::toMenuItemDto)
                .toList();
    }

    @Transactional
    public MenuItemDto saveMenuItem(UUID cafeId, UUID itemId, MenuItemUpsertRequest req) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
        categoryRepository.findByIdAndCafeIdAndArchivedAtIsNull(req.categoryId(), cafeId)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "INVALID_CATEGORY", "Please select a valid category for this cafe."));

        String name = req.name().trim();
        String description = req.description() != null ? req.description().trim() : "";
        String imageUrl = validateImageUrl(req.imageUrl());

        if (itemId == null) {
            if (menuItemRepository.existsByCafeIdAndCategoryIdAndArchivedAtIsNullAndNameIgnoreCase(cafeId, req.categoryId(), name)) {
                throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_ITEM", "An item named \"" + name + "\" already exists in this category.");
            }
            MenuItemEntity item = new MenuItemEntity();
            item.setFranchiseId(cafe.getFranchiseId());
            item.setCafeId(cafeId);
            item.setCategoryId(req.categoryId());
            item.setName(name);
            item.setDescription(description);
            item.setPrice(req.price().setScale(2, RoundingMode.HALF_UP));
            item.setVeg(req.isVeg() == null || req.isVeg());
            item.setAvailable(req.isAvailable() == null || req.isAvailable());
            item.setImageUrl(imageUrl);
            return toMenuItemDto(menuItemRepository.save(item));
        }

        if (menuItemRepository.existsByCafeIdAndCategoryIdAndArchivedAtIsNullAndNameIgnoreCaseAndIdNot(cafeId, req.categoryId(), name, itemId)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_ITEM", "An item named \"" + name + "\" already exists in this category.");
        }
        MenuItemEntity existing = menuItemRepository.findByIdAndCafeIdAndArchivedAtIsNull(itemId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found."));
        existing.setCategoryId(req.categoryId());
        existing.setName(name);
        existing.setDescription(description);
        existing.setPrice(req.price().setScale(2, RoundingMode.HALF_UP));
        if (req.isVeg() != null) existing.setVeg(req.isVeg());
        if (req.isAvailable() != null) existing.setAvailable(req.isAvailable());
        existing.setImageUrl(imageUrl);
        return toMenuItemDto(menuItemRepository.save(existing));
    }

    @Transactional
    public MenuItemDto updateAvailability(UUID cafeId, UUID itemId, boolean isAvailable) {
        MenuItemEntity existing = menuItemRepository.findByIdAndCafeIdAndArchivedAtIsNull(itemId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found."));
        existing.setAvailable(isAvailable);
        return toMenuItemDto(menuItemRepository.save(existing));
    }

    @Transactional
    public void archiveMenuItem(UUID cafeId, UUID itemId) {
        MenuItemEntity existing = menuItemRepository.findByIdAndCafeIdAndArchivedAtIsNull(itemId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found."));
        existing.setArchivedAt(Instant.now());
        existing.setAvailable(false);
        menuItemRepository.save(existing);
    }

    private String validateImageUrl(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String trimmed = raw.trim();
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE_URL", "Image URL must start with http:// or https://.");
            }
            return trimmed;
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE_URL", "Please enter a valid image URL.");
        }
    }

    public CategoryDto toCategoryDto(CategoryEntity c) {
        return new CategoryDto(c.getId(), c.getCafeId(), c.getName(), c.getIcon(), c.getDisplayOrder());
    }

    public MenuItemDto toMenuItemDto(MenuItemEntity m) {
        return new MenuItemDto(
                m.getId(), m.getCafeId(), m.getCategoryId(),
                m.getName(), m.getDescription(), m.getPrice(),
                m.isVeg(), m.isAvailable(), m.getImageUrl()
        );
    }
}
