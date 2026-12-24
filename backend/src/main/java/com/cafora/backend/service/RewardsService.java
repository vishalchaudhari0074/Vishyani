package com.cafora.backend.service;

import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.entity.AppRole;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import com.cafora.backend.security.TenantPrincipal;
import com.cafora.backend.util.PhoneUtils;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cafe-scoped loyalty rewards service mirroring hardened PostgreSQL RPC guards:
 * campaign expiry check, PENDING-only transitions, visit_number range check,
 * and immutable stamp / redemption audit history.
 */
@Service
public class RewardsService {

    private final CafeRepository cafeRepository;
    private final TenantAuthorizationService tenantAuth;
    private final ActivityLogService activityLogService;
    private final JdbcTemplate jdbcTemplate;

    public RewardsService(
            CafeRepository cafeRepository,
            TenantAuthorizationService tenantAuth,
            ActivityLogService activityLogService,
            JdbcTemplate jdbcTemplate
    ) {
        this.cafeRepository = cafeRepository;
        this.tenantAuth = tenantAuth;
        this.activityLogService = activityLogService;
        this.jdbcTemplate = jdbcTemplate;
    }

    public record RewardCampaignDto(
            UUID id, String name, String description, int requiredVisits,
            Instant expiryDate, boolean isActive
    ) {}

    public record RewardCampaignUpsertRequest(
            String name, String description, int requiredVisits,
            Instant expiryDate, boolean isActive
    ) {}

    public record RewardRequestDto(
            UUID id, UUID rewardId, String customerPhone, String customerName,
            String orderId, int visitNumber, int cycleNumber, String activityType,
            String requestStatus, String rejectionReason, Instant submittedAt, Instant verifiedAt
    ) {}

    public record CustomerRewardDto(
            UUID id, UUID rewardId, String customerPhone, String customerName,
            int currentVisitCount, int currentStampCount, int cycleNumber, String status
    ) {}

    private void ensureRewardsEnabled(UUID cafeId) {
        if (!tenantAuth.hasCafeFeature(cafeId, FeatureKeys.REWARDS)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FEATURE_DISABLED", "Loyalty rewards are disabled for this cafe.");
        }
    }

    @Transactional(readOnly = true)
    public List<RewardCampaignDto> listCampaigns(UUID cafeId) {
        ensureRewardsEnabled(cafeId);
        return jdbcTemplate.query(
                """
                SELECT id, name, description, required_visits, expiry_date, is_active
                FROM public.rewards
                WHERE cafe_id = ?
                ORDER BY created_at DESC
                """,
                (rs, rn) -> new RewardCampaignDto(
                        UUID.fromString(rs.getString("id")),
                        rs.getString("name"),
                        rs.getString("description"),
                        rs.getInt("required_visits"),
                        rs.getTimestamp("expiry_date") != null ? rs.getTimestamp("expiry_date").toInstant() : null,
                        rs.getBoolean("is_active")
                ),
                cafeId
        );
    }

    @Transactional
    public RewardCampaignDto saveCampaign(UUID cafeId, UUID rewardId, RewardCampaignUpsertRequest req) {
        ensureRewardsEnabled(cafeId);
        if (req.name() == null || req.name().trim().length() < 2) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_NAME", "Campaign name must be at least 2 characters.");
        }
        int requiredVisits = Math.min(Math.max(req.requiredVisits(), 1), 30);
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));

        Timestamp expiry = req.expiryDate() != null ? Timestamp.from(req.expiryDate()) : null;
        if (rewardId == null) {
            UUID newId = UUID.randomUUID();
            jdbcTemplate.update(
                    """
                    INSERT INTO public.rewards (id, franchise_id, cafe_id, name, description, required_visits, expiry_date, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    newId, cafe.getFranchiseId(), cafeId, req.name().trim(),
                    req.description() != null ? req.description().trim() : "",
                    requiredVisits, expiry, req.isActive()
            );
            return new RewardCampaignDto(newId, req.name().trim(), req.description(), requiredVisits, req.expiryDate(), req.isActive());
        }

        int updated = jdbcTemplate.update(
                """
                UPDATE public.rewards
                SET name = ?, description = ?, required_visits = ?, expiry_date = ?, is_active = ?
                WHERE id = ? AND cafe_id = ?
                """,
                req.name().trim(), req.description() != null ? req.description().trim() : "",
                requiredVisits, expiry, req.isActive(), rewardId, cafeId
        );
        if (updated == 0) {
            throw new ResourceNotFoundException("Reward campaign not found.");
        }
        return new RewardCampaignDto(rewardId, req.name().trim(), req.description(), requiredVisits, req.expiryDate(), req.isActive());
    }

    @Transactional(readOnly = true)
    public List<RewardRequestDto> listRequests(UUID cafeId, String statusFilter) {
        ensureRewardsEnabled(cafeId);
        if (statusFilter != null && !statusFilter.isBlank()) {
            return jdbcTemplate.query(
                    """
                    SELECT id, reward_id, customer_phone, customer_name, order_id, visit_number,
                           cycle_number, activity_type::text, request_status::text, rejection_reason,
                           submitted_at, verified_at
                    FROM public.reward_verification_requests
                    WHERE cafe_id = ? AND request_status::text = ?
                    ORDER BY submitted_at DESC
                    LIMIT 200
                    """,
                    this::mapRequest,
                    cafeId, statusFilter.trim().toUpperCase()
            );
        }
        return jdbcTemplate.query(
                """
                SELECT id, reward_id, customer_phone, customer_name, order_id, visit_number,
                       cycle_number, activity_type::text, request_status::text, rejection_reason,
                       submitted_at, verified_at
                FROM public.reward_verification_requests
                WHERE cafe_id = ?
                ORDER BY submitted_at DESC
                LIMIT 200
                """,
                this::mapRequest,
                cafeId
        );
    }

    @Transactional
    public Map<String, Object> approveRequest(UUID cafeId, UUID requestId) {
        ensureRewardsEnabled(cafeId);
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT r.id, r.franchise_id, r.reward_id, r.customer_phone, r.customer_name,
                       r.order_id, r.visit_number, r.cycle_number, r.request_status::text AS req_status,
                       rw.required_visits, rw.expiry_date, rw.is_active AS reward_active
                FROM public.reward_verification_requests r
                JOIN public.rewards rw ON rw.id = r.reward_id
                WHERE r.id = ? AND r.cafe_id = ?
                FOR UPDATE OF r
                """,
                requestId, cafeId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Verification request not found.");
        }
        Map<String, Object> row = rows.get(0);
        if (!"PENDING".equals(String.valueOf(row.get("req_status")))) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_PROCESSED", "Only PENDING requests can be approved.");
        }
        if (!Boolean.TRUE.equals(row.get("reward_active"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CAMPAIGN_INACTIVE", "This reward campaign is no longer active.");
        }
        Timestamp expiryTs = (Timestamp) row.get("expiry_date");
        if (expiryTs != null && expiryTs.toInstant().isBefore(Instant.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CAMPAIGN_EXPIRED", "This reward campaign has expired.");
        }

        int requiredVisits = ((Number) row.get("required_visits")).intValue();
        int visitNumber = ((Number) row.get("visit_number")).intValue();
        if (visitNumber < 1 || visitNumber > requiredVisits) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_VISIT_NUMBER", "Claim visit number is outside campaign range.");
        }

        UUID franchiseId = UUID.fromString(String.valueOf(row.get("franchise_id")));
        UUID rewardId = UUID.fromString(String.valueOf(row.get("reward_id")));
        String phone = String.valueOf(row.get("customer_phone"));
        String name = row.get("customer_name") != null ? String.valueOf(row.get("customer_name")) : "";
        String orderId = row.get("order_id") != null ? String.valueOf(row.get("order_id")) : null;
        int cycleNumber = ((Number) row.get("cycle_number")).intValue();

        TenantPrincipal caller = tenantAuth.currentPrincipal().orElse(null);
        UUID actorId = caller != null ? caller.userId() : null;
        String actorEmail = caller != null ? caller.email() : "admin";

        jdbcTemplate.update(
                """
                UPDATE public.reward_verification_requests
                SET request_status = 'APPROVED', verified_at = NOW(), verified_by_user_id = ?, verified_by = ?
                WHERE id = ? AND cafe_id = ?
                """,
                actorId, actorEmail, requestId, cafeId
        );

        int newStamps = jdbcTemplate.queryForObject(
                """
                INSERT INTO public.customer_rewards
                  (franchise_id, cafe_id, reward_id, customer_phone, customer_name,
                   current_visit_count, current_stamp_count, cycle_number, status)
                VALUES (?, ?, ?, ?, ?, 1, 1, ?, CASE WHEN 1 >= ? THEN 'UNLOCKED'::public.customer_reward_status ELSE 'ACTIVE'::public.customer_reward_status END)
                ON CONFLICT (cafe_id, customer_phone) DO UPDATE
                SET current_visit_count = public.customer_rewards.current_visit_count + 1,
                    current_stamp_count = LEAST(public.customer_rewards.current_stamp_count + 1, ?),
                    customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), public.customer_rewards.customer_name),
                    status = CASE
                      WHEN LEAST(public.customer_rewards.current_stamp_count + 1, ?) >= ? THEN 'UNLOCKED'::public.customer_reward_status
                      ELSE public.customer_rewards.status
                    END
                RETURNING current_stamp_count
                """,
                Integer.class,
                franchiseId, cafeId, rewardId, phone, name, cycleNumber, requiredVisits,
                requiredVisits, requiredVisits, requiredVisits
        );

        jdbcTemplate.update(
                """
                INSERT INTO public.reward_stamp_history
                  (franchise_id, cafe_id, reward_id, request_id, customer_phone, order_id,
                   visit_number, stamp_number, cycle_number, action, approved_by_user_id, approved_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::public.reward_action_type, ?, ?)
                """,
                franchiseId, cafeId, rewardId, requestId, phone, orderId,
                visitNumber, newStamps, cycleNumber,
                newStamps >= requiredVisits ? "REWARD_UNLOCKED" : "STAMP_AWARDED",
                actorId, actorEmail
        );

        activityLogService.record(actorId, actorEmail, AppRole.cafe_admin, franchiseId, cafeId,
                "REWARD_CLAIM_APPROVED", "reward_verification_requests", requestId.toString(),
                Map.of("stamps", newStamps, "required", requiredVisits));

        return Map.of("success", true, "stamps", newStamps, "unlocked", newStamps >= requiredVisits);
    }

    @Transactional
    public Map<String, Object> rejectRequest(UUID cafeId, UUID requestId, String reason) {
        ensureRewardsEnabled(cafeId);
        TenantPrincipal caller = tenantAuth.currentPrincipal().orElse(null);
        int updated = jdbcTemplate.update(
                """
                UPDATE public.reward_verification_requests
                SET request_status = 'REJECTED', rejection_reason = ?, verified_at = NOW(),
                    verified_by_user_id = ?, verified_by = ?
                WHERE id = ? AND cafe_id = ? AND request_status = 'PENDING'
                """,
                reason != null && !reason.isBlank() ? reason.trim() : "Could not verify activity.",
                caller != null ? caller.userId() : null,
                caller != null ? caller.email() : "admin",
                requestId, cafeId
        );
        if (updated == 0) {
            throw new ApiException(HttpStatus.CONFLICT, "NOT_PENDING", "Verification request not found or already processed.");
        }
        return Map.of("success", true);
    }

    @Transactional
    public Map<String, Object> redeemCustomerReward(UUID cafeId, String rawPhone) {
        ensureRewardsEnabled(cafeId);
        String phone = PhoneUtils.normalizeIndianPhone(rawPhone);
        if (phone.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PHONE", "Valid 10-digit Indian phone number required.");
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, franchise_id, reward_id, cycle_number, status::text AS status
                FROM public.customer_rewards
                WHERE cafe_id = ? AND customer_phone = ?
                FOR UPDATE
                """,
                cafeId, phone
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Customer reward profile not found.");
        }
        Map<String, Object> row = rows.get(0);
        if (!"UNLOCKED".equals(String.valueOf(row.get("status")))) {
            throw new ApiException(HttpStatus.CONFLICT, "NOT_UNLOCKED", "Customer has not unlocked a reward yet.");
        }

        UUID franchiseId = UUID.fromString(String.valueOf(row.get("franchise_id")));
        UUID rewardId = UUID.fromString(String.valueOf(row.get("reward_id")));
        int cycle = ((Number) row.get("cycle_number")).intValue();
        TenantPrincipal caller = tenantAuth.currentPrincipal().orElse(null);

        jdbcTemplate.update(
                """
                INSERT INTO public.reward_redemptions
                  (franchise_id, cafe_id, reward_id, customer_phone, cycle_number, redeemed_by_user_id, redeemed_by)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                franchiseId, cafeId, rewardId, phone, cycle,
                caller != null ? caller.userId() : null,
                caller != null ? caller.email() : "admin"
        );

        jdbcTemplate.update(
                """
                UPDATE public.customer_rewards
                SET current_stamp_count = 0, cycle_number = cycle_number + 1, status = 'ACTIVE'
                WHERE cafe_id = ? AND customer_phone = ?
                """,
                cafeId, phone
        );

        return Map.of("success", true, "nextCycle", cycle + 1);
    }

    @Transactional(readOnly = true)
    public List<CustomerRewardDto> listCustomers(UUID cafeId) {
        ensureRewardsEnabled(cafeId);
        return jdbcTemplate.query(
                """
                SELECT id, reward_id, customer_phone, customer_name, current_visit_count,
                       current_stamp_count, cycle_number, status::text AS status
                FROM public.customer_rewards
                WHERE cafe_id = ?
                ORDER BY updated_at DESC
                LIMIT 200
                """,
                (rs, rn) -> new CustomerRewardDto(
                        UUID.fromString(rs.getString("id")),
                        UUID.fromString(rs.getString("reward_id")),
                        rs.getString("customer_phone"),
                        rs.getString("customer_name"),
                        rs.getInt("current_visit_count"),
                        rs.getInt("current_stamp_count"),
                        rs.getInt("cycle_number"),
                        rs.getString("status")
                ),
                cafeId
        );
    }

    private RewardRequestDto mapRequest(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        return new RewardRequestDto(
                UUID.fromString(rs.getString("id")),
                UUID.fromString(rs.getString("reward_id")),
                rs.getString("customer_phone"),
                rs.getString("customer_name"),
                rs.getString("order_id"),
                rs.getInt("visit_number"),
                rs.getInt("cycle_number"),
                rs.getString("activity_type"),
                rs.getString("request_status"),
                rs.getString("rejection_reason"),
                rs.getTimestamp("submitted_at") != null ? rs.getTimestamp("submitted_at").toInstant() : null,
                rs.getTimestamp("verified_at") != null ? rs.getTimestamp("verified_at").toInstant() : null
        );
    }
}
