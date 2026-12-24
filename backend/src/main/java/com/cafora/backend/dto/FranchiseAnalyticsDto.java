package com.cafora.backend.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record FranchiseAnalyticsDto(
        Summary summary,
        List<CafeRow> cafes,
        List<PopularItem> popularItems
) {
    public record Summary(
            long totalCafes,
            long activeCafes,
            long totalOrders,
            BigDecimal dailySales,
            BigDecimal monthlySales
    ) {}

    public record CafeRow(
            UUID cafeId,
            String name,
            String cafeCode,
            String status,
            long totalOrders,
            long activeOrders,
            BigDecimal totalSales
    ) {}

    public record PopularItem(
            String itemName,
            long totalQuantity,
            BigDecimal totalRevenue
    ) {}
}
