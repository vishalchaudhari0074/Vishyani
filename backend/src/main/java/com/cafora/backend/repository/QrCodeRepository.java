package com.cafora.backend.repository;

import com.cafora.backend.entity.QrCodeEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QrCodeRepository extends JpaRepository<QrCodeEntity, UUID> {
    List<QrCodeEntity> findByCafeIdAndIsActiveTrueAndRevokedAtIsNull(UUID cafeId);
    Optional<QrCodeEntity> findByTableIdAndIsActiveTrueAndRevokedAtIsNull(UUID tableId);
    Optional<QrCodeEntity> findByQrTokenAndIsActiveTrueAndRevokedAtIsNull(String qrToken);
    Optional<QrCodeEntity> findByIdAndCafeId(UUID id, UUID cafeId);
    Optional<QrCodeEntity> findTopByTableIdOrderByVersionDesc(UUID tableId);
}
