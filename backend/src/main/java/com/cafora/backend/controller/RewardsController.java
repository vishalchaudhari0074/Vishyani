package com.cafora.backend.controller;

import com.cafora.backend.service.RewardsService;
import com.cafora.backend.service.RewardsService.CustomerRewardDto;
import com.cafora.backend.service.RewardsService.RewardCampaignDto;
import com.cafora.backend.service.RewardsService.RewardCampaignUpsertRequest;
import com.cafora.backend.service.RewardsService.RewardRequestDto;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/rewards")
@PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'rewards')")
@Tag(name = "Loyalty Rewards", description = "Cafe-scoped reward campaigns, verification claim approval/rejection, and redemptions")
public class RewardsController {

    private final RewardsService rewardsService;

    public RewardsController(RewardsService rewardsService) {
        this.rewardsService = rewardsService;
    }

    @GetMapping("/campaigns")
    public List<RewardCampaignDto> listCampaigns(@PathVariable UUID cafeId) {
        return rewardsService.listCampaigns(cafeId);
    }

    @PostMapping("/campaigns")
    public ResponseEntity<RewardCampaignDto> createCampaign(
            @PathVariable UUID cafeId,
            @RequestBody RewardCampaignUpsertRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(rewardsService.saveCampaign(cafeId, null, request));
    }

    @PutMapping("/campaigns/{rewardId}")
    public RewardCampaignDto updateCampaign(
            @PathVariable UUID cafeId,
            @PathVariable UUID rewardId,
            @RequestBody RewardCampaignUpsertRequest request
    ) {
        return rewardsService.saveCampaign(cafeId, rewardId, request);
    }

    @GetMapping("/requests")
    public List<RewardRequestDto> listRequests(
            @PathVariable UUID cafeId,
            @RequestParam(required = false) String status
    ) {
        return rewardsService.listRequests(cafeId, status);
    }

    @PostMapping("/requests/{requestId}/approve")
    public Map<String, Object> approveRequest(@PathVariable UUID cafeId, @PathVariable UUID requestId) {
        return rewardsService.approveRequest(cafeId, requestId);
    }

    @PostMapping("/requests/{requestId}/reject")
    public Map<String, Object> rejectRequest(
            @PathVariable UUID cafeId,
            @PathVariable UUID requestId,
            @RequestBody(required = false) Map<String, String> body
    ) {
        return rewardsService.rejectRequest(cafeId, requestId, body != null ? body.get("reason") : null);
    }

    @GetMapping("/customers")
    public List<CustomerRewardDto> listCustomers(@PathVariable UUID cafeId) {
        return rewardsService.listCustomers(cafeId);
    }

    @PostMapping("/customers/{phone}/redeem")
    public Map<String, Object> redeem(@PathVariable UUID cafeId, @PathVariable String phone) {
        return rewardsService.redeemCustomerReward(cafeId, phone);
    }
}
