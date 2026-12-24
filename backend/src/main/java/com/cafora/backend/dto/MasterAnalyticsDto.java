package com.cafora.backend.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record MasterAnalyticsDto(Summary summary, List<FranchiseRow> franchises) {
    public record Summary(
            long totalFranchises,
            long activeFranchises,
            long suspendedFranchises,
            long totalCafes,
            long activeCafes,
            long totalAdmins,
            long totalOrders,
            BigDecimal overallSales
    ) {}

    public record FranchiseRow(
            UUID franchiseId,
            String name,
            String franchiseCode,
            String status,
            String modelName,
            long cafeCount,
            long orderCount,
            BigDecimal totalSales
    ) {}
}
