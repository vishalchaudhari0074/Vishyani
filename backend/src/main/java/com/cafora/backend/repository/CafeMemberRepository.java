package com.cafora.backend.repository;

import com.cafora.backend.entity.CafeMemberEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CafeMemberRepository extends JpaRepository<CafeMemberEntity, UUID> {
    List<CafeMemberEntity> findByUserIdAndIsActiveTrue(UUID userId);
    List<CafeMemberEntity> findByCafeIdOrderByCreatedAtAsc(UUID cafeId);
    Optional<CafeMemberEntity> findByIdAndCafeId(UUID id, UUID cafeId);
    Optional<CafeMemberEntity> findByCafeIdAndUserId(UUID cafeId, UUID userId);
    Optional<CafeMemberEntity> findByCafeIdAndUserIdAndIsActiveTrue(UUID cafeId, UUID userId);
    boolean existsByUserIdAndFranchiseId(UUID userId, UUID franchiseId);
    boolean existsByUserIdAndCafeIdAndRole(UUID userId, UUID cafeId, com.cafora.backend.entity.AppRole role);
}
