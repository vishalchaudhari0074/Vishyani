package com.cafora.backend.dto;

public record UploadResponse(
        boolean success,
        String publicUrl,
        String path
) {}
