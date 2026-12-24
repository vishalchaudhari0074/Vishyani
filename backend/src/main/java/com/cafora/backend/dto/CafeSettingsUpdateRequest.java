package com.cafora.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.Map;

public record CafeSettingsUpdateRequest(
        CafeUpdates cafe,
        SettingsUpdates settings
) {
    public record CafeUpdates(
            String name,
            @JsonProperty("logo_url") String logoUrl,
            String address,
            @JsonProperty("contact_number") String contactNumber,
            @JsonProperty("whatsapp_number") String whatsappNumber,
            @JsonProperty("opening_hours") String openingHours
    ) {}

    public record SettingsUpdates(
            String tagline,
            @JsonProperty("currency_symbol") String currencySymbol,
            @JsonProperty("primary_color") String primaryColor,
            @JsonProperty("secondary_color") String secondaryColor,
            @JsonProperty("background_color") String backgroundColor,
            @JsonProperty("accent_color") String accentColor,
            @JsonProperty("highlight_color") String highlightColor,
            @JsonProperty("welcome_enabled") Boolean welcomeEnabled,
            @JsonProperty("welcome_custom_override") Boolean welcomeCustomOverride,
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
            @JsonProperty("sound_alarm_enabled") Boolean soundAlarmEnabled
    ) {}
}
