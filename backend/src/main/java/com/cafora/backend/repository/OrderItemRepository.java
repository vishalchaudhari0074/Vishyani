package com.cafora.backend.repository;

import com.cafora.backend.entity.OrderItemEntity;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderItemRepository extends JpaRepository<OrderItemEntity, UUID> {
    List<OrderItemEntity> findByOrderIdOrderByCreatedAtAsc(UUID orderId);
    List<OrderItemEntity> findByOrderIdInOrderByCreatedAtAsc(Collection<UUID> orderIds);
}
