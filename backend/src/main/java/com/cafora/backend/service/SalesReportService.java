package com.cafora.backend.service;

import com.cafora.backend.constants.FeatureKeys;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeSettingsEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeSettingsRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Timezone- and currency-aware sales aggregation service.
 * Avoids Supabase REST `.in("order_id", ...)` URI-length limits using server-side SQL JOINs.
 */
@Service
public class SalesReportService {

    private final CafeRepository cafeRepository;
    private final CafeSettingsRepository settingsRepository;
    private final TenantAuthorizationService tenantAuth;
    private final JdbcTemplate jdbcTemplate;

    public SalesReportService(
            CafeRepository cafeRepository,
            CafeSettingsRepository settingsRepository,
            TenantAuthorizationService tenantAuth,
            JdbcTemplate jdbcTemplate
    ) {
        this.cafeRepository = cafeRepository;
        this.settingsRepository = settingsRepository;
        this.tenantAuth = tenantAuth;
        this.jdbcTemplate = jdbcTemplate;
    }

    public record SalesSummary(
            String currencySymbol,
            String timezone,
            LocalDate fromDate,
            LocalDate toDate,
            long totalOrders,
            long completedOrders,
            long cancelledOrders,
            BigDecimal grossSales,
            BigDecimal averageOrderValue
    ) {}

    public record TopItem(String itemName, long quantity, BigDecimal revenue) {}

    public record DailyBucket(String date, long orders, BigDecimal revenue) {}

    public record SalesReportResponse(
            SalesSummary summary,
            List<DailyBucket> dailyBreakdown,
            List<TopItem> topItems
    ) {}

    @Transactional(readOnly = true)
    public SalesReportResponse generateReport(UUID cafeId, LocalDate fromDate, LocalDate toDate) {
        if (!tenantAuth.hasCafeFeature(cafeId, FeatureKeys.SALES_REPORTS)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FEATURE_DISABLED", "Sales reports are disabled for this cafe.");
        }
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));
        CafeSettingsEntity settings = settingsRepository.findByCafeId(cafeId).orElseGet(CafeSettingsEntity::new);

        String tz = (cafe.getTimezone() != null && !cafe.getTimezone().isBlank()) ? cafe.getTimezone() : "Asia/Kolkata";
        ZoneId zone;
        try {
            zone = ZoneId.of(tz);
        } catch (Exception ex) {
            tz = "Asia/Kolkata";
            zone = ZoneId.of(tz);
        }

        LocalDate today = LocalDate.now(zone);
        final ZoneId finalZone = zone;
        LocalDate safeFrom = fromDate != null ? fromDate : today.minusDays(29);
        LocalDate safeTo = toDate != null ? toDate : today;
        if (safeTo.isBefore(safeFrom)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE", "End date cannot be before start date.");
        }

        Instant start = safeFrom.atStartOfDay(zone).toInstant();
        Instant end = safeTo.plusDays(1).atStartOfDay(zone).toInstant();
        Timestamp startTs = Timestamp.from(start);
        Timestamp endTs = Timestamp.from(end);

        SalesSummary summary = jdbcTemplate.queryForObject(
                """
                SELECT
                  COUNT(*) AS total_orders,
                  COUNT(*) FILTER (WHERE status = 'Completed') AS completed_orders,
                  COUNT(*) FILTER (WHERE status = 'Cancelled') AS cancelled_orders,
                  COALESCE(SUM(total_amount) FILTER (WHERE status <> 'Cancelled'), 0) AS gross_sales
                FROM public.orders
                WHERE cafe_id = ? AND created_at >= ? AND created_at < ?
                """,
                (rs, rowNum) -> {
                    long total = rs.getLong("total_orders");
                    long completed = rs.getLong("completed_orders");
                    long cancelled = rs.getLong("cancelled_orders");
                    BigDecimal gross = rs.getBigDecimal("gross_sales");
                    long validCount = Math.max(0L, total - cancelled);
                    BigDecimal aov = validCount > 0
                            ? gross.divide(BigDecimal.valueOf(validCount), 2, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO;
                    return new SalesSummary(
                            settings.getCurrencySymbol(),
                            zoneIdString(finalZone),
                            safeFrom,
                            safeTo,
                            total,
                            completed,
                            cancelled,
                            gross,
                            aov
                    );
                },
                cafeId, startTs, endTs
        );

        String finalTz = tz;
        List<DailyBucket> daily = jdbcTemplate.query(
                """
                SELECT
                  to_char(created_at AT TIME ZONE ?, 'YYYY-MM-DD') AS day_key,
                  COUNT(*) AS order_cnt,
                  COALESCE(SUM(total_amount), 0) AS rev
                FROM public.orders
                WHERE cafe_id = ? AND created_at >= ? AND created_at < ? AND status <> 'Cancelled'
                GROUP BY day_key
                ORDER BY day_key ASC
                """,
                (rs, rowNum) -> new DailyBucket(
                        rs.getString("day_key"),
                        rs.getLong("order_cnt"),
                        rs.getBigDecimal("rev")
                ),
                finalTz, cafeId, startTs, endTs
        );

        List<TopItem> topItems = jdbcTemplate.query(
                """
                SELECT oi.item_name, SUM(oi.quantity) AS total_qty, SUM(oi.subtotal) AS total_rev
                FROM public.order_items oi
                JOIN public.orders o ON o.id = oi.order_id
                WHERE o.cafe_id = ? AND o.created_at >= ? AND o.created_at < ? AND o.status <> 'Cancelled'
                GROUP BY oi.item_name
                ORDER BY SUM(oi.quantity) DESC
                LIMIT 15
                """,
                (rs, rowNum) -> new TopItem(
                        rs.getString("item_name"),
                        rs.getLong("total_qty"),
                        rs.getBigDecimal("total_rev")
                ),
                cafeId, startTs, endTs
        );

        return new SalesReportResponse(summary, daily, topItems);
    }

    private String zoneIdString(ZoneId zone) {
        return zone.getId();
    }
}
