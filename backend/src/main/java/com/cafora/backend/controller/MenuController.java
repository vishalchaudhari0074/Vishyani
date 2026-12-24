package com.cafora.backend.controller;

import com.cafora.backend.dto.CategoryDtos.CategoryDto;
import com.cafora.backend.dto.CategoryDtos.CategoryUpsertRequest;
import com.cafora.backend.dto.MenuItemDtos.AvailabilityUpdateRequest;
import com.cafora.backend.dto.MenuItemDtos.MenuItemDto;
import com.cafora.backend.dto.MenuItemDtos.MenuItemUpsertRequest;
import com.cafora.backend.service.MenuService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/menu")
@PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'menu')")
@Tag(name = "Cafe Menu & Categories", description = "Manage cafe-scoped categories and menu items with soft-archiving")
public class MenuController {

    private final MenuService menuService;

    public MenuController(MenuService menuService) {
        this.menuService = menuService;
    }

    @GetMapping("/categories")
    public List<CategoryDto> listCategories(@PathVariable UUID cafeId) {
        return menuService.listCategories(cafeId);
    }

    @PostMapping("/categories")
    public ResponseEntity<CategoryDto> createCategory(
            @PathVariable UUID cafeId,
            @Valid @RequestBody CategoryUpsertRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(menuService.saveCategory(cafeId, null, request));
    }

    @PutMapping("/categories/{categoryId}")
    public CategoryDto updateCategory(
            @PathVariable UUID cafeId,
            @PathVariable UUID categoryId,
            @Valid @RequestBody CategoryUpsertRequest request
    ) {
        return menuService.saveCategory(cafeId, categoryId, request);
    }

    @DeleteMapping("/categories/{categoryId}")
    public ResponseEntity<Void> archiveCategory(@PathVariable UUID cafeId, @PathVariable UUID categoryId) {
        menuService.archiveCategory(cafeId, categoryId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/items")
    public List<MenuItemDto> listItems(@PathVariable UUID cafeId) {
        return menuService.listMenuItems(cafeId);
    }

    @PostMapping("/items")
    public ResponseEntity<MenuItemDto> createItem(
            @PathVariable UUID cafeId,
            @Valid @RequestBody MenuItemUpsertRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(menuService.saveMenuItem(cafeId, null, request));
    }

    @PutMapping("/items/{itemId}")
    public MenuItemDto updateItem(
            @PathVariable UUID cafeId,
            @PathVariable UUID itemId,
            @Valid @RequestBody MenuItemUpsertRequest request
    ) {
        return menuService.saveMenuItem(cafeId, itemId, request);
    }

    @PatchMapping("/items/{itemId}/availability")
    public MenuItemDto updateAvailability(
            @PathVariable UUID cafeId,
            @PathVariable UUID itemId,
            @Valid @RequestBody AvailabilityUpdateRequest request
    ) {
        return menuService.updateAvailability(cafeId, itemId, request.isAvailable());
    }

    @DeleteMapping("/items/{itemId}")
    public ResponseEntity<Void> archiveItem(@PathVariable UUID cafeId, @PathVariable UUID itemId) {
        menuService.archiveMenuItem(cafeId, itemId);
        return ResponseEntity.noContent().build();
    }
}
