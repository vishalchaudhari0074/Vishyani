package com.cafora.backend.repository;

import com.cafora.backend.entity.FranchiseMemberEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FranchiseMemberRepository extends JpaRepository<FranchiseMemberEntity, UUID> {
    List<FranchiseMemberEntity> findByUserIdAndIsActiveTrue(UUID userId);
    List<FranchiseMemberEntity> findByFranchiseIdAndIsActiveTrue(UUID franchiseId);
    Optional<FranchiseMemberEntity> findByFranchiseIdAndUserId(UUID franchiseId, UUID userId);
    boolean existsByFranchiseIdAndUserIdAndIsActiveTrue(UUID franchiseId, UUID userId);
}
