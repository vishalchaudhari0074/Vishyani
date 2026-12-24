package com.cafora.backend.service;

import com.cafora.backend.dto.TableQrDtos.ActiveQrDto;
import com.cafora.backend.dto.TableQrDtos.ArchiveTableResponse;
import com.cafora.backend.dto.TableQrDtos.CafeTableWithQrDto;
import com.cafora.backend.dto.TableQrDtos.CreateTableRequest;
import com.cafora.backend.dto.TableQrDtos.CreateTableResponse;
import com.cafora.backend.dto.TableQrDtos.RegenerateQrResponse;
import com.cafora.backend.dto.TableQrDtos.UpdateTableRequest;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeTableEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseModelEntity;
import com.cafora.backend.entity.QrCodeEntity;
import com.cafora.backend.entity.TableStatus;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeTableRepository;
import com.cafora.backend.repository.FranchiseModelRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.QrCodeRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TableQrService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final CafeRepository cafeRepository;
    private final FranchiseRepository franchiseRepository;
    private final FranchiseModelRepository modelRepository;
    private final CafeTableRepository tableRepository;
    private final QrCodeRepository qrCodeRepository;
    private final TenantAuthorizationService tenantAuth;
    private final JdbcTemplate jdbcTemplate;

    public TableQrService(
            CafeRepository cafeRepository,
            FranchiseRepository franchiseRepository,
            FranchiseModelRepository modelRepository,
            CafeTableRepository tableRepository,
            QrCodeRepository qrCodeRepository,
            TenantAuthorizationService tenantAuth,
            JdbcTemplate jdbcTemplate
    ) {
        this.cafeRepository = cafeRepository;
        this.franchiseRepository = franchiseRepository;
        this.modelRepository = modelRepository;
        this.tableRepository = tableRepository;
        this.qrCodeRepository = qrCodeRepository;
        this.tenantAuth = tenantAuth;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public List<CafeTableWithQrDto> listTables(UUID cafeId) {
        List<CafeTableEntity> tables = tableRepository.findByCafeIdAndArchivedAtIsNullOrderByTableNumberAsc(cafeId);
        List<QrCodeEntity> activeQrs = qrCodeRepository.findByCafeIdAndIsActiveTrueAndRevokedAtIsNull(cafeId);
        Map<UUID, QrCodeEntity> qrByTable = new HashMap<>();
        for (QrCodeEntity q : activeQrs) {
            qrByTable.put(q.getTableId(), q);
        }

        Map<UUID, Long> activeOrderCounts = new HashMap<>();
        jdbcTemplate.query(
                """
                SELECT table_id, COUNT(*) AS cnt
                FROM public.orders
                WHERE cafe_id = ? AND table_id IS NOT NULL AND status IN ('New', 'Accepted', 'Preparing', 'Ready')
                GROUP BY table_id
                """,
                rs -> {
                    activeOrderCounts.put(UUID.fromString(rs.getString("table_id")), rs.getLong("cnt"));
                },
                cafeId
        );

        return tables.stream().map(t -> {
            QrCodeEntity q = qrByTable.get(t.getId());
            return new CafeTableWithQrDto(
                    t.getId(),
                    t.getFranchiseId(),
                    t.getCafeId(),
                    t.getTableNumber(),
                    t.getTableName(),
                    t.getCapacity(),
                    t.getStatus().name(),
                    t.isActive(),
                    t.getArchivedAt(),
                    q != null ? new ActiveQrDto(q.getId(), q.getQrToken(), q.getVersion(), q.getCreatedAt()) : null,
                    activeOrderCounts.getOrDefault(t.getId(), 0L)
            );
        }).toList();
    }

    @Transactional
    public CreateTableResponse createTable(UUID cafeId, CreateTableRequest req) {
        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));

        int maxTables = resolveMaxTables(cafe.getFranchiseId());
        long existingCount = tableRepository.countByCafeIdAndArchivedAtIsNull(cafeId);
        if (existingCount >= maxTables) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "TABLE_LIMIT_REACHED",
                    "Table limit reached (" + maxTables + " max for this franchise plan)."
            );
        }

        if (tableRepository.existsByCafeIdAndTableNumberAndArchivedAtIsNull(cafeId, req.tableNumber())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_TABLE_NUMBER",
                    "Table #" + req.tableNumber() + " already exists in this cafe."
            );
        }

        CafeTableEntity table = new CafeTableEntity();
        table.setFranchiseId(cafe.getFranchiseId());
        table.setCafeId(cafeId);
        table.setTableNumber(req.tableNumber());
        table.setTableName(req.tableName() != null && !req.tableName().isBlank()
                ? req.tableName().trim()
                : "Table " + req.tableNumber());
        table.setCapacity(req.capacity() != null ? req.capacity() : 4);
        table.setStatus(TableStatus.Available);
        table.setActive(true);
        CafeTableEntity savedTable = tableRepository.save(table);

        QrCodeEntity qr = new QrCodeEntity();
        qr.setFranchiseId(cafe.getFranchiseId());
        qr.setCafeId(cafeId);
        qr.setTableId(savedTable.getId());
        qr.setQrToken(generateSecureToken());
        qr.setVersion(1);
        qr.setActive(true);
        tenantAuth.currentPrincipal().ifPresent(p -> qr.setCreatedBy(p.userId()));
        QrCodeEntity savedQr = qrCodeRepository.save(qr);

        return new CreateTableResponse(true, savedTable.getId(), savedQr.getQrToken(), null);
    }

    @Transactional
    public void updateTable(UUID cafeId, UUID tableId, UpdateTableRequest req) {
        CafeTableEntity table = tableRepository.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Table not found."));

        if (tableRepository.existsByCafeIdAndTableNumberAndArchivedAtIsNullAndIdNot(cafeId, req.tableNumber(), tableId)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_TABLE_NUMBER",
                    "Table #" + req.tableNumber() + " already exists in this cafe."
            );
        }

        TableStatus effectiveStatus = TableStatus.Inactive;
        if (Boolean.TRUE.equals(req.isActive())) {
            long activeOrders = countActiveOrdersForTable(tableId);
            effectiveStatus = activeOrders > 0 ? TableStatus.Occupied : TableStatus.Available;
        }

        table.setTableNumber(req.tableNumber());
        table.setTableName(req.tableName() != null && !req.tableName().isBlank()
                ? req.tableName().trim()
                : "Table " + req.tableNumber());
        table.setCapacity(req.capacity());
        table.setActive(Boolean.TRUE.equals(req.isActive()));
        table.setStatus(effectiveStatus);
        tableRepository.save(table);
    }

    @Transactional
    public ArchiveTableResponse archiveTable(UUID cafeId, UUID tableId, boolean force) {
        CafeTableEntity table = tableRepository.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Table not found."));

        long activeOrders = countActiveOrdersForTable(tableId);
        if (activeOrders > 0 && !force) {
            return new ArchiveTableResponse(false, true, activeOrders, "Table has " + activeOrders + " active order(s).");
        }

        Instant now = Instant.now();
        table.setArchivedAt(now);
        table.setActive(false);
        table.setStatus(TableStatus.Inactive);
        tableRepository.save(table);

        qrCodeRepository.findByTableIdAndIsActiveTrueAndRevokedAtIsNull(tableId).ifPresent(q -> {
            q.setActive(false);
            q.setRevokedAt(now);
            tenantAuth.currentPrincipal().ifPresent(p -> q.setRevokedBy(p.userId()));
            qrCodeRepository.save(q);
        });

        return new ArchiveTableResponse(true, false, activeOrders, null);
    }

    @Transactional
    public RegenerateQrResponse regenerateQr(UUID cafeId, UUID tableId) {
        CafeTableEntity table = tableRepository.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Table not found."));

        Instant now = Instant.now();
        int nextVersion = qrCodeRepository.findTopByTableIdOrderByVersionDesc(tableId)
                .map(q -> q.getVersion() + 1)
                .orElse(1);

        qrCodeRepository.findByTableIdAndIsActiveTrueAndRevokedAtIsNull(tableId).ifPresent(old -> {
            old.setActive(false);
            old.setRevokedAt(now);
            tenantAuth.currentPrincipal().ifPresent(p -> old.setRevokedBy(p.userId()));
            qrCodeRepository.save(old);
        });

        QrCodeEntity next = new QrCodeEntity();
        next.setFranchiseId(table.getFranchiseId());
        next.setCafeId(cafeId);
        next.setTableId(tableId);
        next.setQrToken(generateSecureToken());
        next.setVersion(nextVersion);
        next.setActive(true);
        tenantAuth.currentPrincipal().ifPresent(p -> next.setCreatedBy(p.userId()));
        QrCodeEntity saved = qrCodeRepository.save(next);

        return new RegenerateQrResponse(true, saved.getId(), saved.getQrToken(), saved.getVersion(), null);
    }

    @Transactional
    public void revokeQr(UUID cafeId, UUID qrId) {
        QrCodeEntity qr = qrCodeRepository.findByIdAndCafeId(qrId, cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("QR code not found."));
        if (qr.isActive()) {
            qr.setActive(false);
            qr.setRevokedAt(Instant.now());
            tenantAuth.currentPrincipal().ifPresent(p -> qr.setRevokedBy(p.userId()));
            qrCodeRepository.save(qr);
        }
    }

    private int resolveMaxTables(UUID franchiseId) {
        return franchiseRepository.findById(franchiseId)
                .map(FranchiseEntity::getModelId)
                .flatMap(modelRepository::findById)
                .map(FranchiseModelEntity::getMaxTablesPerCafe)
                .orElse(10);
    }

    private long countActiveOrdersForTable(UUID tableId) {
        Long cnt = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM public.orders WHERE table_id = ? AND status IN ('New', 'Accepted', 'Preparing', 'Ready')",
                Long.class,
                tableId
        );
        return cnt != null ? cnt : 0L;
    }

    private String generateSecureToken() {
        byte[] bytes = new byte[16];
        SECURE_RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }
}
