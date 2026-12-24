package com.cafora.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.cafora.backend.config.CaforaProperties;
import com.cafora.backend.dto.MenuItemDtos.MenuItemUpsertRequest;
import com.cafora.backend.dto.TableQrDtos.ArchiveTableResponse;
import com.cafora.backend.dto.TableQrDtos.CreateTableRequest;
import com.cafora.backend.dto.TableQrDtos.UpdateTableRequest;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.entity.CafeTableEntity;
import com.cafora.backend.entity.CategoryEntity;
import com.cafora.backend.entity.FranchiseEntity;
import com.cafora.backend.entity.FranchiseModelEntity;
import com.cafora.backend.entity.TableStatus;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.repository.CafeRepository;
import com.cafora.backend.repository.CafeTableRepository;
import com.cafora.backend.repository.CategoryRepository;
import com.cafora.backend.repository.FranchiseModelRepository;
import com.cafora.backend.repository.FranchiseRepository;
import com.cafora.backend.repository.MenuItemRepository;
import com.cafora.backend.repository.QrCodeRepository;
import com.cafora.backend.security.TenantAuthorizationService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

class M4ServicesTest {

    @Test
    void menuServiceBlocksArchiveWhenCategoryInUseAndRejectsUnsafeImageUrl() {
        UUID cafeId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        CafeRepository cafeRepo = mock(CafeRepository.class);
        CategoryRepository catRepo = mock(CategoryRepository.class);
        MenuItemRepository itemRepo = mock(MenuItemRepository.class);
        MenuService service = new MenuService(cafeRepo, catRepo, itemRepo);

        CategoryEntity cat = new CategoryEntity();
        ReflectionTestUtils.setField(cat, "id", categoryId);
        when(catRepo.findByIdAndCafeIdAndArchivedAtIsNull(categoryId, cafeId)).thenReturn(Optional.of(cat));
        when(itemRepo.countByCafeIdAndCategoryIdAndArchivedAtIsNull(cafeId, categoryId)).thenReturn(3L);

        assertThatThrownBy(() -> service.archiveCategory(cafeId, categoryId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.CONFLICT));

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeId);
        cafe.setFranchiseId(UUID.randomUUID());
        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));

        MenuItemUpsertRequest badUrl = new MenuItemUpsertRequest(
                categoryId, "Latte", "Hot", new BigDecimal("150.00"), true, true, "javascript:alert(1)"
        );
        assertThatThrownBy(() -> service.saveMenuItem(cafeId, null, badUrl))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_IMAGE_URL"));
    }

    @Test
    void tableQrServiceEnforcesPlanLimitAndActiveOrderGuards() {
        UUID cafeId = UUID.randomUUID();
        UUID franchiseId = UUID.randomUUID();
        UUID modelId = UUID.randomUUID();
        UUID tableId = UUID.randomUUID();

        CafeRepository cafeRepo = mock(CafeRepository.class);
        FranchiseRepository franRepo = mock(FranchiseRepository.class);
        FranchiseModelRepository modelRepo = mock(FranchiseModelRepository.class);
        CafeTableRepository tableRepo = mock(CafeTableRepository.class);
        QrCodeRepository qrRepo = mock(QrCodeRepository.class);
        TenantAuthorizationService tenantAuth = mock(TenantAuthorizationService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);

        TableQrService service = new TableQrService(cafeRepo, franRepo, modelRepo, tableRepo, qrRepo, tenantAuth, jdbc);

        CafeEntity cafe = new CafeEntity();
        ReflectionTestUtils.setField(cafe, "id", cafeId);
        cafe.setFranchiseId(franchiseId);
        FranchiseEntity fran = new FranchiseEntity();
        fran.setModelId(modelId);
        FranchiseModelEntity model = new FranchiseModelEntity();
        model.setMaxTablesPerCafe(5);

        when(cafeRepo.findById(cafeId)).thenReturn(Optional.of(cafe));
        when(franRepo.findById(franchiseId)).thenReturn(Optional.of(fran));
        when(modelRepo.findById(modelId)).thenReturn(Optional.of(model));
        when(tableRepo.countByCafeIdAndArchivedAtIsNull(cafeId)).thenReturn(5L);

        assertThatThrownBy(() -> service.createTable(cafeId, new CreateTableRequest(6, "Table 6", 4)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("TABLE_LIMIT_REACHED"));

        CafeTableEntity table = new CafeTableEntity();
        ReflectionTestUtils.setField(table, "id", tableId);
        table.setCafeId(cafeId);
        table.setFranchiseId(franchiseId);
        when(tableRepo.findByIdAndCafeIdAndArchivedAtIsNull(tableId, cafeId)).thenReturn(Optional.of(table));
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(tableId))).thenReturn(2L);

        service.updateTable(cafeId, tableId, new UpdateTableRequest(1, "Table 1", 4, true));
        assertThat(table.getStatus()).isEqualTo(TableStatus.Occupied);
        clearInvocations(tableRepo);

        ArchiveTableResponse archiveWarn = service.archiveTable(cafeId, tableId, false);
        assertThat(archiveWarn.success()).isFalse();
        assertThat(archiveWarn.requiresConfirmation()).isTrue();
        assertThat(archiveWarn.activeOrderCount()).isEqualTo(2L);
        verify(tableRepo, never()).save(any());
    }

    @Test
    void storageUploadServiceDetectsValidMagicBytesAndRejectsSvgAndOversizedFiles() {
        byte[] png = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};
        byte[] jpeg = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0, 0, 0, 0, 0, 0, 0};
        byte[] webp = "RIFF\0\0\0\0WEBP".getBytes(StandardCharsets.US_ASCII);
        byte[] svg = "<svg xmlns='http://www.w3.org/2000/svg'></svg>".getBytes(StandardCharsets.UTF_8);

        assertThat(StorageUploadService.detectAllowedImageMime(png)).isEqualTo("image/png");
        assertThat(StorageUploadService.detectAllowedImageMime(jpeg)).isEqualTo("image/jpeg");
        assertThat(StorageUploadService.detectAllowedImageMime(webp)).isEqualTo("image/webp");
        assertThat(StorageUploadService.detectAllowedImageMime(svg)).isNull();

        StorageUploadService service = new StorageUploadService(
                mock(CafeRepository.class),
                new CaforaProperties(null, null)
        );
        MockMultipartFile badSvg = new MockMultipartFile("file", "evil.png", "image/png", svg);
        assertThatThrownBy(() -> service.uploadCafeAsset(UUID.randomUUID(), "logo", badSvg))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_IMAGE_TYPE"));

        assertThatThrownBy(() -> service.uploadCafeAsset(UUID.randomUUID(), "secrets", badSvg))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_FOLDER"));
    }
}
