package com.cafora.backend.controller;

import com.cafora.backend.dto.UploadResponse;
import com.cafora.backend.service.StorageUploadService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/cafes/{cafeId}/uploads")
@Tag(name = "Cafe Asset Uploads", description = "Validated PNG/JPEG/WebP upload proxy to Supabase Storage")
public class UploadController {

    private final StorageUploadService storageUploadService;

    public UploadController(StorageUploadService storageUploadService) {
        this.storageUploadService = storageUploadService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("@tenantAuth.hasCafePermission(#cafeId, 'menu') or @tenantAuth.hasCafePermission(#cafeId, 'settings')")
    public UploadResponse upload(
            @PathVariable UUID cafeId,
            @RequestParam("folder") String folder,
            @RequestParam("file") MultipartFile file
    ) {
        return storageUploadService.uploadCafeAsset(cafeId, folder, file);
    }
}
