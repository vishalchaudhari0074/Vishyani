package com.cafora.backend.controller;

import com.cafora.backend.dto.OrderDtos.CreatePublicOrderRequest;
import com.cafora.backend.dto.OrderDtos.CreatePublicOrderResponse;
import com.cafora.backend.dto.OrderDtos.OrderDto;
import com.cafora.backend.dto.OrderDtos.PublicQrContextResponse;
import com.cafora.backend.service.OrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public/qr/{cafePublicCode}/{tableToken}")
@Tag(name = "Public QR Ordering", description = "Anonymous table-side QR menu, server-priced ordering, and hardened order tracking")
public class PublicQrController {

    private final OrderService orderService;

    public PublicQrController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    @Operation(summary = "Resolve cafe branding, table details, categories, and menu items for an active QR token")
    public PublicQrContextResponse resolve(
            @PathVariable String cafePublicCode,
            @PathVariable String tableToken
    ) {
        return orderService.resolvePublicQrContext(cafePublicCode, tableToken);
    }

    @PostMapping("/orders")
    @Operation(summary = "Place a server-priced customer order and receive a signed tracking token")
    public ResponseEntity<CreatePublicOrderResponse> createOrder(
            @PathVariable String cafePublicCode,
            @PathVariable String tableToken,
            @Valid @RequestBody CreatePublicOrderRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(orderService.createPublicOrder(cafePublicCode, tableToken, request));
    }

    @GetMapping("/orders")
    @Operation(summary = "Track orders using signed X-Tracking-Token or exact orderNumber (masked phone)")
    public List<OrderDto> listOrders(
            @PathVariable String cafePublicCode,
            @PathVariable String tableToken,
            @RequestHeader(value = "X-Tracking-Token", required = false) String trackingToken,
            @RequestParam(value = "orderNumber", required = false) String orderNumber
    ) {
        return orderService.listPublicOrders(cafePublicCode, tableToken, trackingToken, orderNumber);
    }
}
