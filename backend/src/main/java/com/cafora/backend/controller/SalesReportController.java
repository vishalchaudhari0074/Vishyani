package com.cafora.backend.controller;

import com.cafora.backend.service.SalesReportService;
import com.cafora.backend.service.SalesReportService.SalesReportResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/reports")
@PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'reports')")
@Tag(name = "Sales Reports", description = "Timezone- and currency-aware sales aggregations without URI-length limits")
public class SalesReportController {

    private final SalesReportService salesReportService;

    public SalesReportController(SalesReportService salesReportService) {
        this.salesReportService = salesReportService;
    }

    @GetMapping("/sales")
    public SalesReportResponse salesReport(
            @PathVariable UUID cafeId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate
    ) {
        return salesReportService.generateReport(cafeId, fromDate, toDate);
    }
}
