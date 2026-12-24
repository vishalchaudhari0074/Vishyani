package com.cafora.backend.repository;

import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.UserRoleEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRoleRepository extends JpaRepository<UserRoleEntity, UUID> {
    boolean existsByUserIdAndRoleAndIsActiveTrue(UUID userId, AppRole role);
}
