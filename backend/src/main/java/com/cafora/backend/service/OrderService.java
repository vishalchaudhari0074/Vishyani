package com.cafora.backend.service;

import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.dto.CategoryDtos.CategoryDto;
import com.cafora.backend.dto.MenuItemDtos.MenuItemDto;
import com.cafora.backend.dto.OrderDtos.CreatePublicOrderRequest;
import com.cafora.backend.dto.OrderDtos.CreatePublicOrderResponse;
import com.cafora.backend.dto.OrderDtos.OrderDto;
import com.cafora.backend.dto.OrderDtos.OrderLineItemDto;
import com.cafora.backend.dto.OrderDtos.PagedOrdersResponse;
import com.cafora.backend.dto.OrderDtos.PublicOrderLineRequest;
import com.cafora.backend.dto.OrderDtos.PublicQrContextResponse;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.entity.CafeTableEntity;
import com.cafora.backend.entity.EntityStatus;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.MenuItemEntity;
import com.cafora.backend.entity.NotificationEntity;
import com.cafora.backend.entity.OrderEntity;
import com.cafora.backend.entity.OrderItemEntity;
import com.cafora.backend.entity.OrderStatus;
import com.cafora.backend.entity.QrCodeEntity;
import com.cafora.backend.entity.TableStatus;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.repository.CafeTableRepository;
import com.cafora.backend.repository.CategoryRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.MenuItemRepository;
import com.cafora.backend.repository.NotificationRepository;
import com.cafora.backend.repository.OrderItemRepository;
import com.cafora.backend.repository.OrderRepository;
import com.cafora.backend.repository.QrCodeRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.security.TenantPrincipal;
import com.cafora.backend.util.PhoneUtils;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private static final Set<OrderStatus> ACTIVE_STATUSES = EnumSet.of(
            OrderStatus.New, OrderStatus.Accepted, OrderStatus.Preparing, OrderStatus.Ready
    );
    private static final Set<OrderStatus> TERMINAL_STATUSES = EnumSet.of(
            OrderStatus.Completed, OrderStatus.Cancelled
    );
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final DateTimeFormatter ORDER_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final CafeRepository cafeRepository;
    private final FranchiseRepository franchiseRepository;
    private final CafeSettingsRepository settingsRepository;
    private final CafeTableRepository tableRepository;
    private final QrCodeRepository qrCodeRepository;
    private final CategoryRepository categoryRepository;
    private final MenuItemRepository menuItemRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final NotificationRepository notificationRepository;
    private final TenantAuthorizationService tenantAuth;
    private final ActivityLogService activityLogService;
    private final CustomerTrackingTokenService trackingTokenService;

    public OrderService(
            CafeRepository cafeRepository,
            FranchiseRepository franchiseRepository,
            CafeSettingsRepository settingsRepository,
            CafeTableRepository tableRepository,
            QrCodeRepository qrCodeRepository,
            CategoryRepository categoryRepository,
            MenuItemRepository menuItemRepository,
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            NotificationRepository notificationRepository,
            TenantAuthorizationService tenantAuth,
            ActivityLogService activityLogService,
            CustomerTrackingTokenService trackingTokenService
    ) {
        this.cafeRepository = cafeRepository;
        this.franchiseRepository = franchiseRepository;
        this.settingsRepository = settingsRepository;
        this.tableRepository = tableRepository;
        this.qrCodeRepository = qrCodeRepository;
        this.categoryRepository = categoryRepository;
        this.menuItemRepository = menuItemRepository;
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.notificationRepository = notificationRepository;
        this.tenantAuth = tenantAuth;
        this.activityLogService = activityLogService;
        this.trackingTokenService = trackingTokenService;
    }

    private record ResolvedQr(CafeEntity cafe, FranchiseEntity franchise, CafeTableEntity table, QrCodeEntity qr) {}

    private ResolvedQr resolveActiveQr(String cafePublicCode, String tableToken) {
        if (cafePublicCode == null || cafePublicCode.isBlank() || tableToken == null || tableToken.isBlank()) {
            return null;
        }
        CafeEntity cafe = cafeRepository.findByPublicCodeIgnoreCase(cafePublicCode.trim()).orElse(null);
        if (cafe == null || cafe.getStatus() != EntityStatus.ACTIVE) return null;

        FranchiseEntity franchise = franchiseRepository.findById(cafe.getFranchiseId()).orElse(null);
        if (franchise == null || franchise.getStatus() != EntityStatus.ACTIVE) return null;

        QrCodeEntity qr = qrCodeRepository.findByQrTokenAndIsActiveTrueAndRevokedAtIsNull(tableToken.trim()).orElse(null);
        if (qr == null || !qr.getCafeId().equals(cafe.getId())) return null;

        CafeTableEntity table = tableRepository.findByIdAndCafeIdAndArchivedAtIsNull(qr.getTableId(), cafe.getId()).orElse(null);
        if (table == null || !table.isActive()) return null;

        return new ResolvedQr(cafe, franchise, table, qr);
    }

    @Transactional(readOnly = true)
    public PublicQrContextResponse resolvePublicQrContext(String cafePublicCode, String tableToken) {
        ResolvedQr resolved = resolveActiveQr(cafePublicCode, tableToken);
        if (resolved == null) {
            return new PublicQrContextResponse(
                    false,
                    "This QR code is invalid, revoked, or the cafe/table is currently unavailable.",
                    cafePublicCode,
                    tableToken,
                    null,
                    null,
                    List.of(),
                    List.of()
            );
        }

        CafeEntity cafe = resolved.cafe();
        CafeSettingsEntity s = settingsRepository.findByCafeId(cafe.getId()).orElseGet(CafeSettingsEntity::new);

        Map<String, Object> cafeMap = new LinkedHashMap<>();
        cafeMap.put("id", cafe.getId());
        cafeMap.put("franchiseId", cafe.getFranchiseId());
        cafeMap.put("franchiseName", resolved.franchise().getName());
        cafeMap.put("name", cafe.getName());
        cafeMap.put("publicCode", cafe.getPublicCode());
        cafeMap.put("logoUrl", cafe.getLogoUrl());
        cafeMap.put("address", cafe.getAddress());
        cafeMap.put("contactNumber", cafe.getContactNumber());
        cafeMap.put("whatsappNumber", cafe.getWhatsappNumber());
        cafeMap.put("openingHours", cafe.getOpeningHours());
        cafeMap.put("timezone", cafe.getTimezone());
        cafeMap.put("tagline", s.getTagline());
        cafeMap.put("currencySymbol", s.getCurrencySymbol());
        cafeMap.put("primaryColor", s.getPrimaryColor());
        cafeMap.put("accentColor", s.getAccentColor());
        cafeMap.put("highlightColor", s.getHighlightColor());
        cafeMap.put("customerSettings", s.getCustomerSettings() != null ? s.getCustomerSettings() : Map.of());
        cafeMap.put("rewardsEnabled", tenantAuth.hasCafeFeature(cafe.getId(), FeatureKeys.REWARDS));

        Map<String, Object> tableMap = Map.of(
                "id", resolved.table().getId(),
                "qrCodeId", resolved.qr().getId(),
                "tableNumber", resolved.table().getTableNumber(),
                "tableName", resolved.table().getTableName()
        );

        List<CategoryDto> categories = categoryRepository
                .findByCafeIdAndArchivedAtIsNullOrderByDisplayOrderAscNameAsc(cafe.getId())
                .stream()
                .map(c -> new CategoryDto(c.getId(), c.getCafeId(), c.getName(), c.getIcon(), c.getDisplayOrder()))
                .toList();

        List<MenuItemDto> menuItems = menuItemRepository
                .findByCafeIdAndArchivedAtIsNullOrderByCreatedAtAsc(cafe.getId())
                .stream()
                .map(m -> new MenuItemDto(
                        m.getId(), m.getCafeId(), m.getCategoryId(),
                        m.getName(), m.getDescription(), m.getPrice(),
                        m.isVeg(), m.isAvailable(), m.getImageUrl()
                ))
                .toList();

        return new PublicQrContextResponse(true, null, cafePublicCode, tableToken, cafeMap, tableMap, categories, menuItems);
    }

    @Transactional
    public CreatePublicOrderResponse createPublicOrder(
            String cafePublicCode,
            String tableToken,
            CreatePublicOrderRequest req
    ) {
        ResolvedQr resolved = resolveActiveQr(cafePublicCode, tableToken);
        if (resolved == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "INVALID_QR", "This table QR code is inactive or invalid.");
        }

        CafeEntity cafe = resolved.cafe();
        if (!tenantAuth.hasCafeFeature(cafe.getId(), FeatureKeys.QR_ORDERING)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FEATURE_DISABLED", "QR ordering is currently disabled for this cafe.");
        }

        String phone = PhoneUtils.normalizeIndianPhone(req.customerPhone());
        if (phone.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PHONE", "Please enter a valid 10-digit Indian mobile number.");
        }

        String cleanName = req.customerName().trim();
        if (cleanName.length() < 2 || cleanName.contains("<")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_NAME", "Please enter a valid customer name.");
        }

        // Anti-spam rate limit: max 5 orders per phone per cafe in 2 minutes
        long recentCount = orderRepository.countByCafeIdAndCustomerPhoneAndCreatedAtAfter(
                cafe.getId(), phone, Instant.now().minusSeconds(120)
        );
        if (recentCount >= 5) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Too many orders placed recently. Please wait a moment.");
        }

        // Compute authoritative prices purely from DB menu_items
        BigDecimal subtotal = BigDecimal.ZERO;
        List<OrderItemEntity> orderItems = new ArrayList<>();
        for (PublicOrderLineRequest line : req.items()) {
            MenuItemEntity item = menuItemRepository.findByIdAndCafeIdAndArchivedAtIsNull(line.menuItemId(), cafe.getId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "ITEM_NOT_FOUND", "One or more selected menu items are no longer available."));
            if (!item.isAvailable()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "ITEM_UNAVAILABLE", "\"" + item.getName() + "\" is currently unavailable.");
            }
            BigDecimal lineTotal = item.getPrice().multiply(BigDecimal.valueOf(line.quantity())).setScale(2, RoundingMode.HALF_UP);
            subtotal = subtotal.add(lineTotal);

            OrderItemEntity oi = new OrderItemEntity();
            oi.setFranchiseId(cafe.getFranchiseId());
            oi.setCafeId(cafe.getId());
            oi.setMenuItemId(item.getId());
            oi.setItemName(item.getName());
            oi.setUnitPrice(item.getPrice());
            oi.setQuantity(line.quantity());
            oi.setSubtotal(lineTotal);
            oi.setVegSnapshot(item.isVeg());
            orderItems.add(oi);
        }

        OrderEntity order = new OrderEntity();
        order.setFranchiseId(cafe.getFranchiseId());
        order.setCafeId(cafe.getId());
        order.setTableId(resolved.table().getId());
        order.setQrCodeId(resolved.qr().getId());
        order.setOrderNumber(generateUniqueOrderNumber(cafe.getId(), cafe.getTimezone()));
        order.setTableNumberSnapshot(resolved.table().getTableNumber());
        order.setTableNameSnapshot(resolved.table().getTableName());
        order.setCustomerName(cleanName);
        order.setCustomerPhone(phone);
        order.setSubtotal(subtotal);
        order.setTotalAmount(subtotal);
        order.setStatus(OrderStatus.New);
        order.setNotes(req.notes() != null && !req.notes().isBlank() ? req.notes().trim() : null);

        OrderEntity savedOrder = orderRepository.save(order);
        for (OrderItemEntity oi : orderItems) {
            oi.setOrderId(savedOrder.getId());
        }
        List<OrderItemEntity> savedItems = orderItemRepository.saveAll(orderItems);

        CafeTableEntity table = resolved.table();
        if (table.getStatus() != TableStatus.Occupied) {
            table.setStatus(TableStatus.Occupied);
            tableRepository.save(table);
        }

        NotificationEntity notif = new NotificationEntity();
        notif.setFranchiseId(cafe.getFranchiseId());
        notif.setCafeId(cafe.getId());
        notif.setTargetRole(AppRole.cafe_admin);
        notif.setType("NEW_ORDER");
        notif.setTitle("New Order " + savedOrder.getOrderNumber());
        notif.setMessage("Table " + table.getTableNumber() + " placed an order (" + savedOrder.getTotalAmount() + ").");
        notif.setMetadata(Map.of("order_id", savedOrder.getId().toString(), "order_number", savedOrder.getOrderNumber()));
        notif.setRead(false);
        notificationRepository.save(notif);

        String trackingToken = trackingTokenService.issue(cafe.getId(), phone);
        return new CreatePublicOrderResponse(true, toOrderDto(savedOrder, savedItems, false), trackingToken, null);
    }

    /**
     * Hardened customer order lookup:
     * - If a valid signed X-Tracking-Token is provided, returns that verified phone's recent orders.
     * - Otherwise requires an exact orderNumber and masks customerPhone to protect against IDOR scraping.
     */
    @Transactional(readOnly = true)
    public List<OrderDto> listPublicOrders(
            String cafePublicCode,
            String tableToken,
            String trackingToken,
            String orderNumber
    ) {
        ResolvedQr resolved = resolveActiveQr(cafePublicCode, tableToken);
        if (resolved == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "INVALID_QR", "This table QR code is inactive or invalid.");
        }
        UUID cafeId = resolved.cafe().getId();

        var verifiedPhone = trackingTokenService.verifyAndExtractPhone(trackingToken, cafeId);
        if (verifiedPhone.isPresent()) {
            List<OrderEntity> orders = orderRepository.findByCafeIdAndCustomerPhoneOrderByCreatedAtDesc(
                    cafeId, verifiedPhone.get(), PageRequest.of(0, 20)
            );
            return attachItems(orders, false);
        }

        if (orderNumber != null && !orderNumber.isBlank()) {
            OrderEntity single = orderRepository.findByCafeIdAndOrderNumber(cafeId, orderNumber.trim())
                    .orElseThrow(() -> new ResourceNotFoundException("Order not found."));
            return attachItems(List.of(single), true);
        }

        throw new ApiException(
                HttpStatus.UNAUTHORIZED,
                "TRACKING_TOKEN_REQUIRED",
                "Provide a valid tracking token or exact order number to view order status."
        );
    }

    @Transactional(readOnly = true)
    public PagedOrdersResponse listCafeOrders(UUID cafeId, List<OrderStatus> statuses, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        PageRequest pageable = PageRequest.of(safePage, safeSize);

        Page<OrderEntity> result = (statuses != null && !statuses.isEmpty())
                ? orderRepository.findByCafeIdAndStatusInOrderByCreatedAtDesc(cafeId, statuses, pageable)
                : orderRepository.findByCafeIdOrderByCreatedAtDesc(cafeId, pageable);

        return new PagedOrdersResponse(
                attachItems(result.getContent(), false),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

    @Transactional
    public OrderDto updateOrderStatus(UUID cafeId, UUID orderId, OrderStatus nextStatus) {
        if (!tenantAuth.hasCafeFeature(cafeId, FeatureKeys.ORDER_MANAGEMENT)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FEATURE_DISABLED", "Order management is disabled for this cafe.");
        }
        OrderEntity order = orderRepository.findByIdAndCafeId(orderId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found."));

        if (TERMINAL_STATUSES.contains(order.getStatus()) && order.getStatus() != nextStatus) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "INVALID_TRANSITION",
                    "Cannot change status of an order that is already " + order.getStatus() + "."
            );
        }

        OrderStatus prev = order.getStatus();
        order.setStatus(nextStatus);
        OrderEntity saved = orderRepository.save(order);

        if (saved.getTableId() != null && TERMINAL_STATUSES.contains(nextStatus)) {
            long remaining = orderRepository.countByCafeIdAndTableIdAndStatusIn(cafeId, saved.getTableId(), ACTIVE_STATUSES);
            if (remaining == 0) {
                tableRepository.findByIdAndCafeIdAndArchivedAtIsNull(saved.getTableId(), cafeId).ifPresent(t -> {
                    if (t.isActive() && t.getStatus() == TableStatus.Occupied) {
                        t.setStatus(TableStatus.Available);
                        tableRepository.save(t);
                    }
                });
            }
        }

        TenantPrincipal p = tenantAuth.currentPrincipal().orElse(null);
        AppRole role = resolveActorRole(p, saved.getFranchiseId(), cafeId);
        activityLogService.record(
                p != null ? p.userId() : null,
                p != null ? p.email() : null,
                role,
                saved.getFranchiseId(),
                cafeId,
                "ORDER_STATUS_UPDATED",
                "orders",
                saved.getId().toString(),
                Map.of("orderNumber", saved.getOrderNumber(), "from", prev.name(), "to", nextStatus.name())
        );

        return attachItems(List.of(saved), false).get(0);
    }

    @Transactional
    public void deleteOrder(UUID cafeId, UUID orderId) {
        OrderEntity order = orderRepository.findByIdAndCafeId(orderId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found."));
        orderRepository.delete(order);

        TenantPrincipal p = tenantAuth.currentPrincipal().orElse(null);
        AppRole role = resolveActorRole(p, order.getFranchiseId(), cafeId);
        activityLogService.record(
                p != null ? p.userId() : null,
                p != null ? p.email() : null,
                role,
                order.getFranchiseId(),
                cafeId,
                "ORDER_DELETED",
                "orders",
                orderId.toString(),
                Map.of("orderNumber", order.getOrderNumber())
        );
    }

    private List<OrderDto> attachItems(List<OrderEntity> orders, boolean maskPhone) {
        if (orders.isEmpty()) return List.of();
        List<UUID> ids = orders.stream().map(OrderEntity::getId).toList();
        Map<UUID, List<OrderItemEntity>> grouped = new HashMap<>();
        for (OrderItemEntity item : orderItemRepository.findByOrderIdInOrderByCreatedAtAsc(ids)) {
            grouped.computeIfAbsent(item.getOrderId(), k -> new ArrayList<>()).add(item);
        }
        return orders.stream()
                .map(o -> toOrderDto(o, grouped.getOrDefault(o.getId(), List.of()), maskPhone))
                .toList();
    }

    private OrderDto toOrderDto(OrderEntity o, List<OrderItemEntity> items, boolean maskPhone) {
        String phone = maskPhone && o.getCustomerPhone() != null && o.getCustomerPhone().length() >= 4
                ? "******" + o.getCustomerPhone().substring(o.getCustomerPhone().length() - 4)
                : o.getCustomerPhone();
        List<OrderLineItemDto> lineDtos = items.stream()
                .map(i -> new OrderLineItemDto(
                        i.getId(), i.getMenuItemId(), i.getItemName(),
                        i.getUnitPrice(), i.getQuantity(), i.getSubtotal(), i.isVegSnapshot()
                ))
                .toList();
        return new OrderDto(
                o.getId(), o.getFranchiseId(), o.getCafeId(), o.getTableId(),
                o.getOrderNumber(), o.getTableNumberSnapshot(), o.getTableNameSnapshot(),
                o.getCustomerName(), phone, o.getSubtotal(), o.getTotalAmount(),
                o.getStatus().name(), o.getNotes(), o.getCreatedAt(), o.getUpdatedAt(), lineDtos
        );
    }

    private String generateUniqueOrderNumber(UUID cafeId, String timezone) {
        ZoneId zone;
        try {
            zone = ZoneId.of(timezone != null && !timezone.isBlank() ? timezone : "Asia/Kolkata");
        } catch (Exception ex) {
            zone = ZoneId.of("Asia/Kolkata");
        }
        String datePart = LocalDate.now(zone).format(ORDER_DATE_FMT);
        for (int attempt = 0; attempt < 8; attempt++) {
            int rand = 100000 + SECURE_RANDOM.nextInt(900000);
            String candidate = "SC-" + datePart + "-" + rand;
            if (!orderRepository.existsByCafeIdAndOrderNumber(cafeId, candidate)) {
                return candidate;
            }
        }
        return "SC-" + datePart + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
    }

    private AppRole resolveActorRole(TenantPrincipal p, UUID franchiseId, UUID cafeId) {
        if (p == null) return AppRole.staff;
        if (p.masterAdmin()) return AppRole.master_admin;
        if (tenantAuth.isFranchiseAdmin(franchiseId)) return AppRole.franchise_admin;
        if (tenantAuth.isCafeAdmin(cafeId)) return AppRole.cafe_admin;
        return AppRole.staff;
    }
}
