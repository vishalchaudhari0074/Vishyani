package com.cafora.backend.controller;

import com.cafora.backend.dto.TableQrDtos.ArchiveTableResponse;
import com.cafora.backend.dto.TableQrDtos.CafeTableWithQrDto;
import com.cafora.backend.dto.TableQrDtos.CreateTableRequest;
import com.cafora.backend.dto.TableQrDtos.CreateTableResponse;
import com.cafora.backend.dto.TableQrDtos.RegenerateQrResponse;
import com.cafora.backend.dto.TableQrDtos.UpdateTableRequest;
import com.cafora.backend.service.TableQrService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/tables")
@Tag(name = "Cafe Tables & QR Codes", description = "Manage dynamic tables, plan limits, and revocable QR tokens")
public class TableQrController {

    private final TableQrService tableQrService;

    public TableQrController(TableQrService tableQrService) {
        this.tableQrService = tableQrService;
    }

    @GetMapping
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'tables') or @tenantAuth.hasCafePermission(#cafeId, 'qr')")
    public List<CafeTableWithQrDto> list(@PathVariable UUID cafeId) {
        return tableQrService.listTables(cafeId);
    }

    @PostMapping
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'tables')")
    public ResponseEntity<CreateTableResponse> create(
            @PathVariable UUID cafeId,
            @Valid @RequestBody CreateTableRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(tableQrService.createTable(cafeId, request));
    }

    @PutMapping("/{tableId}")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'tables')")
    public ResponseEntity<Void> update(
            @PathVariable UUID cafeId,
            @PathVariable UUID tableId,
            @Valid @RequestBody UpdateTableRequest request
    ) {
        tableQrService.updateTable(cafeId, tableId, request);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{tableId}")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'tables')")
    public ArchiveTableResponse archive(
            @PathVariable UUID cafeId,
            @PathVariable UUID tableId,
            @RequestParam(defaultValue = "false") boolean force
    ) {
        return tableQrService.archiveTable(cafeId, tableId, force);
    }

    @PostMapping("/{tableId}/qr/regenerate")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'qr')")
    public RegenerateQrResponse regenerateQr(@PathVariable UUID cafeId, @PathVariable UUID tableId) {
        return tableQrService.regenerateQr(cafeId, tableId);
    }

    @DeleteMapping("/qr/{qrId}")
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'qr')")
    public ResponseEntity<Void> revokeQr(@PathVariable UUID cafeId, @PathVariable UUID qrId) {
        tableQrService.revokeQr(cafeId, qrId);
        return ResponseEntity.noContent().build();
    }
}
