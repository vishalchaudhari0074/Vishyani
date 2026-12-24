package com.cafora.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "cafe_settings", schema = "public")
public class CafeSettingsEntity {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "franchise_id", nullable = false)
    private UUID franchiseId;

    @Column(name = "cafe_id", nullable = false, unique = true)
    private UUID cafeId;

    @Column(nullable = false)
    private String tagline = "Scan · Order · Enjoy";

    @Column(name = "primary_color", nullable = false)
    private String primaryColor = "#132043";

    @Column(name = "secondary_color", nullable = false)
    private String secondaryColor = "#1b2b57";

    @Column(name = "background_color", nullable = false)
    private String backgroundColor = "#0b132b";

    @Column(name = "accent_color", nullable = false)
    private String accentColor = "#2f5fde";

    @Column(name = "highlight_color", nullable = false)
    private String highlightColor = "#f4b400";

    @Column(name = "currency_symbol", nullable = false)
    private String currencySymbol = "₹";

    @Column(name = "welcome_enabled", nullable = false)
    private boolean welcomeEnabled = true;

    @Column(name = "welcome_custom_override", nullable = false)
    private boolean welcomeCustomOverride = false;

    @Column(name = "welcome_heading", nullable = false)
    private String welcomeHeading = "Welcome to {cafe_name}";

    @Column(name = "welcome_subtitle", nullable = false)
    private String welcomeSubtitle = "Freshly Prepared · Crafted For You";

    @Column(name = "welcome_message", nullable = false)
    private String welcomeMessage = "Your table is ready. Explore our menu and order effortlessly from your phone.";

    @Column(name = "welcome_logo_url")
    private String welcomeLogoUrl;

    @Column(name = "welcome_background_image_url")
    private String welcomeBackgroundImageUrl;

    @Column(name = "font_preference", nullable = false)
    private String fontPreference = "display";

    @Column(name = "animation_style", nullable = false)
    private String animationStyle = "floating_elements";

    @Column(name = "animation_duration", nullable = false)
    private java.math.BigDecimal animationDuration = new java.math.BigDecimal("2.8");

    @Column(name = "qr_headline", nullable = false)
    private String qrHeadline = "ORDER FROM YOUR TABLE";

    @Column(name = "qr_subheadline", nullable = false)
    private String qrSubheadline = "GOOD FOOD · GREAT VIBES";

    @Column(name = "qr_footer_text", nullable = false)
    private String qrFooterText = "Scan to Order";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "qr_card_config", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> qrCardConfig;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "customer_settings", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> customerSettings;

    @Column(name = "sound_alarm_enabled", nullable = false)
    private boolean soundAlarmEnabled = true;

    public UUID getId() { return id; }
    public UUID getFranchiseId() { return franchiseId; }
    public UUID getCafeId() { return cafeId; }
    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }
    public String getCurrencySymbol() { return currencySymbol; }
    public void setCurrencySymbol(String currencySymbol) { this.currencySymbol = currencySymbol; }
    public String getPrimaryColor() { return primaryColor; }
    public void setPrimaryColor(String primaryColor) { this.primaryColor = primaryColor; }
    public String getSecondaryColor() { return secondaryColor; }
    public void setSecondaryColor(String secondaryColor) { this.secondaryColor = secondaryColor; }
    public String getBackgroundColor() { return backgroundColor; }
    public void setBackgroundColor(String backgroundColor) { this.backgroundColor = backgroundColor; }
    public String getAccentColor() { return accentColor; }
    public void setAccentColor(String accentColor) { this.accentColor = accentColor; }
    public String getHighlightColor() { return highlightColor; }
    public void setHighlightColor(String highlightColor) { this.highlightColor = highlightColor; }
    public boolean isWelcomeEnabled() { return welcomeEnabled; }
    public void setWelcomeEnabled(boolean welcomeEnabled) { this.welcomeEnabled = welcomeEnabled; }
    public boolean isWelcomeCustomOverride() { return welcomeCustomOverride; }
    public void setWelcomeCustomOverride(boolean welcomeCustomOverride) { this.welcomeCustomOverride = welcomeCustomOverride; }
    public String getWelcomeHeading() { return welcomeHeading; }
    public void setWelcomeHeading(String welcomeHeading) { this.welcomeHeading = welcomeHeading; }
    public String getWelcomeSubtitle() { return welcomeSubtitle; }
    public void setWelcomeSubtitle(String welcomeSubtitle) { this.welcomeSubtitle = welcomeSubtitle; }
    public String getWelcomeMessage() { return welcomeMessage; }
    public void setWelcomeMessage(String welcomeMessage) { this.welcomeMessage = welcomeMessage; }
    public String getWelcomeLogoUrl() { return welcomeLogoUrl; }
    public void setWelcomeLogoUrl(String welcomeLogoUrl) { this.welcomeLogoUrl = welcomeLogoUrl; }
    public String getWelcomeBackgroundImageUrl() { return welcomeBackgroundImageUrl; }
    public void setWelcomeBackgroundImageUrl(String welcomeBackgroundImageUrl) { this.welcomeBackgroundImageUrl = welcomeBackgroundImageUrl; }
    public String getFontPreference() { return fontPreference; }
    public void setFontPreference(String fontPreference) { this.fontPreference = fontPreference; }
    public String getAnimationStyle() { return animationStyle; }
    public void setAnimationStyle(String animationStyle) { this.animationStyle = animationStyle; }
    public java.math.BigDecimal getAnimationDuration() { return animationDuration; }
    public void setAnimationDuration(java.math.BigDecimal animationDuration) { this.animationDuration = animationDuration; }
    public String getQrHeadline() { return qrHeadline; }
    public void setQrHeadline(String qrHeadline) { this.qrHeadline = qrHeadline; }
    public String getQrSubheadline() { return qrSubheadline; }
    public void setQrSubheadline(String qrSubheadline) { this.qrSubheadline = qrSubheadline; }
    public String getQrFooterText() { return qrFooterText; }
    public void setQrFooterText(String qrFooterText) { this.qrFooterText = qrFooterText; }
    public Map<String, Object> getQrCardConfig() { return qrCardConfig; }
    public void setQrCardConfig(Map<String, Object> qrCardConfig) { this.qrCardConfig = qrCardConfig; }
    public Map<String, Object> getCustomerSettings() { return customerSettings; }
    public void setCustomerSettings(Map<String, Object> customerSettings) { this.customerSettings = customerSettings; }
    public boolean isSoundAlarmEnabled() { return soundAlarmEnabled; }
    public void setSoundAlarmEnabled(boolean soundAlarmEnabled) { this.soundAlarmEnabled = soundAlarmEnabled; }
}
