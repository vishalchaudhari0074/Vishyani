package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

public record CafeDetailsResponse(
        CafeDto cafe,
        CafeSettingsDto settings,
        Map<String, Object> franchiseBranding
) {
    public record CafeSettingsDto(
            UUID id,
            @JsonProperty("franchise_id") UUID franchiseId,
            @JsonProperty("cafe_id") UUID cafeId,
            String tagline,
            @JsonProperty("currency_symbol") String currencySymbol,
            @JsonProperty("primary_color") String primaryColor,
            @JsonProperty("secondary_color") String secondaryColor,
            @JsonProperty("background_color") String backgroundColor,
            @JsonProperty("accent_color") String accentColor,
            @JsonProperty("highlight_color") String highlightColor,
            @JsonProperty("welcome_enabled") boolean welcomeEnabled,
            @JsonProperty("welcome_custom_override") boolean welcomeCustomOverride,
            @JsonProperty("welcome_heading") String welcomeHeading,
            @JsonProperty("welcome_subtitle") String welcomeSubtitle,
            @JsonProperty("welcome_message") String welcomeMessage,
            @JsonProperty("welcome_logo_url") String welcomeLogoUrl,
            @JsonProperty("welcome_background_image_url") String welcomeBackgroundImageUrl,
            @JsonProperty("font_preference") String fontPreference,
            @JsonProperty("animation_style") String animationStyle,
            @JsonProperty("animation_duration") BigDecimal animationDuration,
            @JsonProperty("qr_headline") String qrHeadline,
            @JsonProperty("qr_subheadline") String qrSubheadline,
            @JsonProperty("qr_footer_text") String qrFooterText,
            @JsonProperty("qr_card_config") Map<String, Object> qrCardConfig,
            @JsonProperty("customer_settings") Map<String, Object> customerSettings,
            @JsonProperty("sound_alarm_enabled") boolean soundAlarmEnabled
    ) {}
}
