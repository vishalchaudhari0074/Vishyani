package com.cafora.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.cafora.backend.config.CaforaProperties;
import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.dto.OrderDtos.CreatePublicOrderRequest;
import com.cafora.backend.dto.OrderDtos.CreatePublicOrderResponse;
import com.cafora.backend.dto.OrderDtos.OrderDto;
import com.cafora.backend.dto.OrderDtos.PublicOrderLineRequest;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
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
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

class M5OrdersTest {

    private CustomerTrackingTokenService tokenService() {
        return new CustomerTrackingTokenService(new CaforaProperties(
                new CaforaProperties.SupabaseProps("https://x.supabase.co", "", "", "authenticated", "test-hmac-secret-at-least-32-bytes-long!!", ""),
                null
        ));
    }

    @Test
    void trackingTokenVerifiesOnlyMatchingCafeAndUnmodifiedSignature() {
        CustomerTrackingTokenService ts = tokenService();
        UUID cafeA = UUID.randomUUID();
        UUID cafeB = UUID.randomUUID();

        String tok = ts.issue(cafeA, "9876543210");
        assertThat(ts.verifyAndExtractPhone(tok, cafeA)).contains("9876543210");
        assertThat(ts.verifyAndExtractPhone(tok, cafeB)).isEmpty();
        assertThat(ts.verifyAndExtractPhone(tok + "x", cafeA)).isEmpty();
    }

    @Test
    void createPublicOrderPricesFromDbRateLimitsAndPersistsNotification() {
        UUID franId = UUID.randomUUID();
        UUID cafeId = UUID.randomUUID();
        UUID tableId = UUID.randomUUID();
        UUID qrId = UUID.randomUUID();
        UUID itemId = UUID.randomUUID();

        CafeRepository cafeRepo = mock(CafeRepository.class);
        FranchiseRepository franRepo = mock(FranchiseRepository.class);
        CafeTableRepository tableRepo = mock(CafeTableRepository.class);
        QrCodeRepository qrRepo = mock(QrCodeRepository.class);
        MenuItemRepository menuRepo = mock(MenuItemRepository.class);
        OrderRepository orderRepo = mock(OrderRepository.class);
        OrderItemRepository orderItemRepo = mock(OrderItemRepository.class);
        NotificationRepository notifRepo = mock(NotificationRepository.class);
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);

        OrderService service = new OrderService(
                cafeRepo, franRepo, mock(CafeSettingsRepository.class), tableRepo, qrRepo,
                mock(CategoryRepository.class), menuRepo, orderRepo, orderItemRepo, notifRepo,
                tenantAuth, mock(ActivityLogService.class), tokenService()
        );

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeId);
        cafe.setFranchiseId(franId);
        cafe.setPublicCode("vishyani-main");
        cafe.setStatus(EntityStatus.ACTIVE);
        cafe.setTimezone("Asia/Kolkata");

        FranchiseEntity fran = new FranchiseEntity();
        ReflectionTestUtils.setField(fran, "id", franId);
        fran.setStatus(EntityStatus.ACTIVE);

        CafeTableEntity table = new CafeTableEntity();
        ReflectionTestUtils.setField(table, "id", tableId);
        table.setCafeId(cafeId);
        table.setTableNumber(3);
        table.setTableName("Window 3");
        table.setActive(true);
        table.setStatus(TableStatus.Available);

        QrCodeEntity qr = new QrCodeEntity();
        ReflectionTestUtils.setField(qr, "id", qrId);
        qr.setCafeId(cafeId);
        qr.setTableId(tableId);
        qr.setQrToken("tok_valid_12345678901234567890");
        qr.setActive(true);

        MenuItemEntity latte = new MenuItemEntity();
        ReflectionTestUtils.setField(latte, "id", itemId);
        latte.setName("Cold Brew");
        latte.setPrice(new BigDecimal("180.00"));
        latte.setVeg(true);
        latte.setAvailable(true);

        when(cafeRepo.findByPublicCodeIgnoreCase("vishyani-main")).thenReturn(Optional.of(cafe));
        when(franRepo.findById(franId)).thenReturn(Optional.of(fran));
        when(qrRepo.findByQrTokenAndIsActiveTrueAndRevokedAtIsNull(qr.getQrToken())).thenReturn(Optional.of(qr));
        when(tableRepo.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)).thenReturn(Optional.of(table));
        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.QR_ORDERING)).thenReturn(true);
        when(orderRepo.countByCafeIdAndCustomerPhoneAndCreatedAtAfter(eq(cafeId), eq("9876543210"), any())).thenReturn(0L);
        when(menuRepo.findByIdAndCafeIdAndArchivedAtIsNull(itemId, cafeId)).thenReturn(Optional.of(latte));
        when(orderRepo.save(any(OrderEntity.class))).thenAnswer(inv -> {
            OrderEntity o = inv.getArgument(0);
            ReflectionTestUtils.setField(o, "id", UUID.randomUUID());
            return o;
        });
        when(orderItemRepo.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));

        CreatePublicOrderRequest req = new CreatePublicOrderRequest(
                "Aarav Sharma", "+91 98765 43210", "Less ice",
                List.of(new PublicOrderLineRequest(itemId, 2))
        );

        CreatePublicOrderResponse resp = service.createPublicOrder("vishyani-main", qr.getQrToken(), req);

        assertThat(resp.success()).isTrue();
        assertThat(resp.order().totalAmount()).isEqualByComparingTo("360.00");
        assertThat(resp.trackingToken()).isNotBlank();
        assertThat(table.getStatus()).isEqualTo(TableStatus.Occupied);
        verify(notifRepo).save(any(NotificationEntity.class));

        // Rate limit check
        when(orderRepo.countByCafeIdAndCustomerPhoneAndCreatedAtAfter(eq(cafeId), eq("9876543210"), any())).thenReturn(5L);
        assertThatThrownBy(() -> service.createPublicOrder("vishyani-main", qr.getQrToken(), req))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }

    @Test
    void publicOrdersRequiresTokenOrExactOrderNumberAndMasksPhone() {
        UUID franId = UUID.randomUUID();
        UUID cafeId = UUID.randomUUID();
        UUID tableId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        CafeRepository cafeRepo = mock(CafeRepository.class);
        FranchiseRepository franRepo = mock(FranchiseRepository.class);
        CafeTableRepository tableRepo = mock(CafeTableRepository.class);
        QrCodeRepository qrRepo = mock(QrCodeRepository.class);
        OrderRepository orderRepo = mock(OrderRepository.class);
        OrderItemRepository orderItemRepo = mock(OrderItemRepository.class);

        OrderService service = new OrderService(
                cafeRepo, franRepo, mock(CafeSettingsRepository.class), tableRepo, qrRepo,
                mock(CategoryRepository.class), mock(MenuItemRepository.class), orderRepo, orderItemRepo,
                mock(NotificationRepository.class), mock(TenantAuthorizationService.class),
                mock(ActivityLogService.class), tokenService()
        );

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeId);
        cafe.setFranchiseId(franId);
        cafe.setStatus(EntityStatus.ACTIVE);
        FranchiseEntity fran = new FranchiseEntity();
        fran.setStatus(EntityStatus.ACTIVE);
        CafeTableEntity table = new CafeTableEntity();
        table.setActive(true);
        QrCodeEntity qr = new QrCodeEntity();
        qr.setCafeId(cafeId);
        qr.setTableId(tableId);

        when(cafeRepo.findByPublicCodeIgnoreCase("vishyani")).thenReturn(Optional.of(cafe));
        when(franRepo.findById(franId)).thenReturn(Optional.of(fran));
        when(qrRepo.findByQrTokenAndIsActiveTrueAndRevokedAtIsNull("tok")).thenReturn(Optional.of(qr));
        when(tableRepo.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)).thenReturn(Optional.of(table));

        assertThatThrownBy(() -> service.listPublicOrders("vishyani", "tok", null, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED));

        OrderEntity order = new OrderEntity();
        ReflectionTestUtils.setField(order, "id", orderId);
        order.setOrderNumber("SC-20261224-123456");
        order.setCustomerPhone("9876543210");
        order.setStatus(OrderStatus.Preparing);
        order.setTotalAmount(new BigDecimal("180.00"));
        when(orderRepo.findByCafeIdAndOrderNumber(cafeId, "SC-20261224-123456")).thenReturn(Optional.of(order));
        when(orderItemRepo.findByOrderIdInOrderByCreatedAtAsc(List.of(orderId))).thenReturn(List.<OrderItemEntity>of());

        List<OrderDto> res = service.listPublicOrders("vishyani", "tok", null, "SC-20261224-123456");
        assertThat(res).hasSize(1);
        assertThat(res.get(0).customerPhone()).isEqualTo("******3210");
    }

    @Test
    void updateOrderStatusBlocksTerminalTransitionAndReleasesTable() {
        UUID franId = UUID.randomUUID();
        UUID cafeId = UUID.randomUUID();
        UUID tableId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID actorId = UUID.randomUUID();

        CafeTableRepository tableRepo = mock(CafeTableRepository.class);
        OrderRepository orderRepo = mock(OrderRepository.class);
        OrderItemRepository orderItemRepo = mock(OrderItemRepository.class);
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);
        ActivityLogService logService = mock(ActivityLogService.class);

        OrderService service = new OrderService(
                mock(CafeRepository.class), mock(FranchiseRepository.class), mock(CafeSettingsRepository.class),
                tableRepo, mock(QrCodeRepository.class), mock(CategoryRepository.class), mock(MenuItemRepository.class),
                orderRepo, orderItemRepo, mock(NotificationRepository.class), tenantAuth, logService, tokenService()
        );

        OrderEntity order = new OrderEntity();
        ReflectionTestUtils.setField(order, "id", orderId);
        order.setFranchiseId(franId);
        order.setCafeId(cafeId);
        order.setTableId(tableId);
        order.setOrderNumber("SC-20261224-999999");
        order.setStatus(OrderStatus.Ready);

        CafeTableEntity table = new CafeTableEntity();
        table.setActive(true);
        table.setStatus(TableStatus.Occupied);

        when(tenantAuth.hasCafeFeature(cafeId, FeatureKeys.ORDER_MANAGEMENT)).thenReturn(true);
        when(orderRepo.findByIdAndCafeId(orderId, cafeId)).thenReturn(Optional.of(order));
        when(orderRepo.save(order)).thenReturn(order);
        when(orderRepo.countByCafeIdAndTableIdAndStatusIn(eq(cafeId), eq(tableId), any())).thenReturn(0L);
        when(tableRepo.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)).thenReturn(Optional.of(table));
        when(orderItemRepo.findByOrderIdInOrderByCreatedAtAsc(List.of(orderId))).thenReturn(List.of());
        when(tenantAuth.currentPrincipal()).thenReturn(Optional.of(
                new TenantPrincipal(actorId, "cafe@vishyani.app", false, Set.of(), Set.of(cafeId))
        ));
        when(tenantAuth.isCafeAdmin(cafeId)).thenReturn(true);

        service.updateOrderStatus(cafeId, orderId, OrderStatus.Completed);

        assertThat(order.getStatus()).isEqualTo(OrderStatus.Completed);
        assertThat(table.getStatus()).isEqualTo(TableStatus.Available);
        verify(logService).record(
                eq(actorId), eq("cafe@vishyani.app"), eq(AppRole.cafe_admin),
                eq(franId), eq(cafeId), eq("ORDER_STATUS_UPDATED"),
                eq("orders"), eq(orderId.toString()), any()
        );

        assertThatThrownBy(() -> service.updateOrderStatus(cafeId, orderId, OrderStatus.Preparing))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_TRANSITION"));
    }
}
