package com.cafora.backend.dto;

import com.cafora.backend.entity.OrderStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class OrderDtos {
    private OrderDtos() {}

    public record OrderLineItemDto(
            UUID id,
            UUID menuItemId,
            String itemName,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal subtotal,
            boolean isVeg
    ) {}

    public record OrderDto(
            UUID id,
            UUID franchiseId,
            UUID cafeId,
            UUID tableId,
            String orderNumber,
            int tableNumber,
            String tableName,
            String customerName,
            String customerPhone,
            BigDecimal subtotal,
            BigDecimal totalAmount,
            String status,
            String notes,
            Instant createdAt,
            Instant updatedAt,
            List<OrderLineItemDto> items
    ) {}

    public record PublicOrderLineRequest(
            @NotNull UUID menuItemId,
            @Min(1) @Max(50) int quantity
    ) {}

    public record CreatePublicOrderRequest(
            @NotBlank @Size(min = 2, max = 50) String customerName,
            @NotBlank @Size(min = 10, max = 16) String customerPhone,
            @Size(max = 300) String notes,
            @NotEmpty @Size(max = 50) @Valid List<PublicOrderLineRequest> items
    ) {}

    public record CreatePublicOrderResponse(
            boolean success,
            OrderDto order,
            String trackingToken,
            String error
    ) {}

    public record UpdateOrderStatusRequest(
            @NotNull OrderStatus status
    ) {}

    public record PagedOrdersResponse(
            List<OrderDto> items,
            int page,
            int size,
            long totalElements,
            int totalPages
    ) {}

    public record PublicQrContextResponse(
            boolean valid,
            String reason,
            String cafePublicCode,
            String tableToken,
            Map<String, Object> cafe,
            Map<String, Object> table,
            List<CategoryDtos.CategoryDto> categories,
            List<MenuItemDtos.MenuItemDto> menuItems
    ) {}
}
