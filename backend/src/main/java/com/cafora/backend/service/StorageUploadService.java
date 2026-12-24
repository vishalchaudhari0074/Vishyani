package com.cafora.backend.service;

import com.cafora.backend.config.CaforaProperties;
import com.cafora.backend.dto.UploadResponse;
import com.cafora.backend.entity.CafeEntity;
import com.cafora.backend.exception.ApiException;
import com.cafora.backend.exception.ResourceNotFoundException;
import com.cafora.backend.repository.CafeRepository;
import java.io.IOException;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

/**
 * Hardened server-side proxy for uploading cafe image assets to Supabase Storage.
 * Rejects SVG/HTML/arbitrary content via both MIME check and magic-byte sniffing.
 */
@Service
public class StorageUploadService {

    static final long MAX_BYTES = 5L * 1024L * 1024L;
    private static final Set<String> ALLOWED_FOLDERS = Set.of("logo", "menu", "welcome");

    private final CafeRepository cafeRepository;
    private final CaforaProperties.SupabaseProps props;

    public StorageUploadService(CafeRepository cafeRepository, CaforaProperties properties) {
        this.cafeRepository = cafeRepository;
        this.props = properties.supabase();
    }

    public UploadResponse uploadCafeAsset(UUID cafeId, String folder, MultipartFile file) {
        String safeFolder = folder == null ? "" : folder.trim().toLowerCase();
        if (!ALLOWED_FOLDERS.contains(safeFolder)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FOLDER", "Folder must be logo, menu, or welcome.");
        }
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "EMPTY_FILE", "Please select an image file.");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", "Image must be 5 MB or smaller.");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "FILE_READ_ERROR", "Could not read uploaded file.");
        }

        String verifiedMime = detectAllowedImageMime(bytes);
        if (verifiedMime == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE_TYPE", "Only valid PNG, JPEG, and WebP images are allowed.");
        }

        CafeEntity cafe = cafeRepository.findById(cafeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cafe not found."));

        String ext = switch (verifiedMime) {
            case "image/jpeg" -> "jpg";
            case "image/webp" -> "webp";
            default -> "png";
        };
        String objectPath = "cafes/" + cafe.getFranchiseId() + "/" + cafeId + "/" + safeFolder + "/"
                + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 8) + "." + ext;

        String baseUrl = props.normalizedUrl();
        String key = props.serviceRoleKey() == null ? "" : props.serviceRoleKey().trim();
        if (baseUrl.isBlank() || key.isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_NOT_CONFIGURED", "Supabase Storage is not configured on the backend.");
        }

        try {
            RestClient.builder()
                    .baseUrl(baseUrl + "/storage/v1")
                    .defaultHeader("apikey", key)
                    .defaultHeader("Authorization", "Bearer " + key)
                    .build()
                    .post()
                    .uri("/object/cafe-assets/" + objectPath)
                    .header("x-upsert", "true")
                    .contentType(MediaType.parseMediaType(verifiedMime))
                    .body(bytes)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "STORAGE_UPLOAD_FAILED", "Failed to upload image asset.");
        }

        String publicUrl = baseUrl + "/storage/v1/object/public/cafe-assets/" + objectPath;
        return new UploadResponse(true, publicUrl, objectPath);
    }

    static String detectAllowedImageMime(byte[] bytes) {
        if (bytes == null || bytes.length < 12) return null;
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if ((bytes[0] & 0xFF) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47
                && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A) {
            return "image/png";
        }
        // JPEG: FF D8 FF
        if ((bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        // WebP: RIFF....WEBP
        if (bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
            return "image/webp";
        }
        return null;
    }
}
