package com.cafora.backend.controller;

import com.cafora.backend.dto.OrderDtos.OrderDto;
import com.cafora.backend.dto.OrderDtos.PagedOrdersResponse;
import com.cafora.backend.dto.OrderDtos.UpdateOrderStatusRequest;
import com.cafora.backend.entity.OrderStatus;
import com.cafora.backend.service.OrderService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/orders")
@Tag(name = "Cafe Orders & Kitchen", description = "Paginated order list, validated kitchen status transitions, and admin deletion")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'orders')")
    public PagedOrdersResponse list(
            @PathVariable UUID cafeId,
            @RequestParam(required = false) List<OrderStatus> statuses,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        return orderService.listCafeOrders(cafeId, statuses, page, size);
    }

    @PatchMapping("/{orderId}/status")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'orders')")
    public OrderDto updateStatus(
            @PathVariable UUID cafeId,
            @PathVariable UUID orderId,
            @Valid @RequestBody UpdateOrderStatusRequest request
    ) {
        return orderService.updateOrderStatus(cafeId, orderId, request.status());
    }

    @DeleteMapping("/{orderId}")
    @PreAuthorize("@tenantAuth.isCafeAdmin(#cafeId)")
    public ResponseEntity<Void> delete(@PathVariable UUID cafeId, @PathVariable UUID orderId) {
        orderService.deleteOrder(cafeId, orderId);
        return ResponseEntity.noContent().build();
    }
}
