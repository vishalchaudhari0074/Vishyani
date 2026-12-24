package com.cafora.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "platform_welcome_settings", schema = "public")
public class PlatformWelcomeSettingsEntity {

    @Id
    private Boolean id = Boolean.TRUE;

    @Column(name = "welcome_enabled", nullable = false)
    private boolean welcomeEnabled = true;

    @Column(name = "allow_cafe_customization", nullable = false)
    private boolean allowCafeCustomization = true;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "allowed_animation_styles", nullable = false, columnDefinition = "text[]")
    private List<String> allowedAnimationStyles = List.of(
            "elegant_fade", "smooth_zoom", "floating_elements", "gradient_motion", "premium_luxury", "minimal"
    );

    @Column(name = "max_duration_seconds", nullable = false)
    private BigDecimal maxDurationSeconds = new BigDecimal("6.0");

    @Column(name = "default_heading", nullable = false)
    private String defaultHeading = "Welcome to {cafe_name}";

    @Column(name = "default_subtitle", nullable = false)
    private String defaultSubtitle = "Freshly Prepared · Crafted For You";

    @Column(name = "default_message", nullable = false)
    private String defaultMessage = "Your table is ready. Explore our menu and order effortlessly from your phone.";

    @Column(name = "default_animation_style", nullable = false)
    private String defaultAnimationStyle = "floating_elements";

    @Column(name = "default_duration_seconds", nullable = false)
    private BigDecimal defaultDurationSeconds = new BigDecimal("2.8");

    @Column(name = "default_primary_color", nullable = false)
    private String defaultPrimaryColor = "#132043";

    @Column(name = "default_secondary_color", nullable = false)
    private String defaultSecondaryColor = "#1b2b57";

    @Column(name = "default_background_color", nullable = false)
    private String defaultBackgroundColor = "#0b132b";

    @Column(name = "default_accent_color", nullable = false)
    private String defaultAccentColor = "#2f5fde";

    @Column(name = "updated_by")
    private UUID updatedBy;

    public Boolean getId() { return id; }
    public void setId(Boolean id) { this.id = id; }
    public boolean isWelcomeEnabled() { return welcomeEnabled; }
    public void setWelcomeEnabled(boolean welcomeEnabled) { this.welcomeEnabled = welcomeEnabled; }
    public boolean isAllowCafeCustomization() { return allowCafeCustomization; }
    public void setAllowCafeCustomization(boolean allowCafeCustomization) { this.allowCafeCustomization = allowCafeCustomization; }
    public List<String> getAllowedAnimationStyles() { return allowedAnimationStyles; }
    public void setAllowedAnimationStyles(List<String> allowedAnimationStyles) { this.allowedAnimationStyles = allowedAnimationStyles; }
    public BigDecimal getMaxDurationSeconds() { return maxDurationSeconds; }
    public void setMaxDurationSeconds(BigDecimal maxDurationSeconds) { this.maxDurationSeconds = maxDurationSeconds; }
    public String getDefaultHeading() { return defaultHeading; }
    public void setDefaultHeading(String defaultHeading) { this.defaultHeading = defaultHeading; }
    public String getDefaultSubtitle() { return defaultSubtitle; }
    public void setDefaultSubtitle(String defaultSubtitle) { this.defaultSubtitle = defaultSubtitle; }
    public String getDefaultMessage() { return defaultMessage; }
    public void setDefaultMessage(String defaultMessage) { this.defaultMessage = defaultMessage; }
    public String getDefaultAnimationStyle() { return defaultAnimationStyle; }
    public void setDefaultAnimationStyle(String defaultAnimationStyle) { this.defaultAnimationStyle = defaultAnimationStyle; }
    public BigDecimal getDefaultDurationSeconds() { return defaultDurationSeconds; }
    public void setDefaultDurationSeconds(BigDecimal defaultDurationSeconds) { this.defaultDurationSeconds = defaultDurationSeconds; }
    public String getDefaultPrimaryColor() { return defaultPrimaryColor; }
    public void setDefaultPrimaryColor(String defaultPrimaryColor) { this.defaultPrimaryColor = defaultPrimaryColor; }
    public String getDefaultSecondaryColor() { return defaultSecondaryColor; }
    public void setDefaultSecondaryColor(String defaultSecondaryColor) { this.defaultSecondaryColor = defaultSecondaryColor; }
    public String getDefaultBackgroundColor() { return defaultBackgroundColor; }
    public void setDefaultBackgroundColor(String defaultBackgroundColor) { this.defaultBackgroundColor = defaultBackgroundColor; }
    public String getDefaultAccentColor() { return defaultAccentColor; }
    public void setDefaultAccentColor(String defaultAccentColor) { this.defaultAccentColor = defaultAccentColor; }
    public UUID getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(UUID updatedBy) { this.updatedBy = updatedBy; }
}
