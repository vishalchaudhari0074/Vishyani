package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.math.BigDecimal;
import java.util.List;

public record PlatformWelcomeSettingsDto(
        @JsonProperty("welcome_enabled") boolean welcomeEnabled,
        @JsonProperty("allow_cafe_customization") boolean allowCafeCustomization,
        @NotEmpty @JsonProperty("allowed_animation_styles") List<String> allowedAnimationStyles,
        @DecimalMin("1.5") @DecimalMax("8.0") @JsonProperty("max_duration_seconds") BigDecimal maxDurationSeconds,
        @NotBlank @JsonProperty("default_heading") String defaultHeading,
        @JsonProperty("default_subtitle") String defaultSubtitle,
        @JsonProperty("default_message") String defaultMessage,
        @NotBlank @JsonProperty("default_animation_style") String defaultAnimationStyle,
        @DecimalMin("1.0") @DecimalMax("8.0") @JsonProperty("default_duration_seconds") BigDecimal defaultDurationSeconds,
        @JsonProperty("default_primary_color") String defaultPrimaryColor,
        @JsonProperty("default_secondary_color") String defaultSecondaryColor,
        @JsonProperty("default_background_color") String defaultBackgroundColor,
        @JsonProperty("default_accent_color") String defaultAccentColor
) {}
