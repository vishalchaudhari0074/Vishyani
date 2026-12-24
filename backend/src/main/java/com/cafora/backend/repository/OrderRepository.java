package com.cafora.backend.repository;

import com.cafora.backend.entity.OrderEntity;
import com.cafora.backend.entity.OrderStatus;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<OrderEntity, UUID> {
    Page<OrderEntity> findByCafeIdOrderByCreatedAtDesc(UUID cafeId, Pageable pageable);
    Page<OrderEntity> findByCafeIdAndStatusInOrderByCreatedAtDesc(UUID cafeId, Collection<OrderStatus> statuses, Pageable pageable);
    List<OrderEntity> findByCafeIdAndCreatedAtBetweenOrderByCreatedAtDesc(UUID cafeId, Instant start, Instant end);
    List<OrderEntity> findByCafeIdAndCustomerPhoneOrderByCreatedAtDesc(UUID cafeId, String customerPhone, Pageable pageable);
    Optional<OrderEntity> findByIdAndCafeId(UUID id, UUID cafeId);
    Optional<OrderEntity> findByCafeIdAndOrderNumber(UUID cafeId, String orderNumber);
    long countByCafeIdAndTableIdAndStatusIn(UUID cafeId, UUID tableId, Collection<OrderStatus> statuses);
    long countByCafeIdAndCustomerPhoneAndCreatedAtAfter(UUID cafeId, String customerPhone, Instant after);
    boolean existsByCafeIdAndOrderNumber(UUID cafeId, String orderNumber);
}
