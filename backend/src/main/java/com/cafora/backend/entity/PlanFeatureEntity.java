package com.cafora.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "plan_features", schema = "public")
public class PlanFeatureEntity {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "model_id", nullable = false)
    private UUID modelId;

    @Column(name = "module_key", nullable = false)
    private String moduleKey;

    @Column(name = "is_enabled", nullable = false)
    private boolean isEnabled = false;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "config_limits", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> configLimits;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private Instant updatedAt;

    public UUID getId() { return id; }
    public UUID getModelId() { return modelId; }
    public void setModelId(UUID modelId) { this.modelId = modelId; }
    public String getModuleKey() { return moduleKey; }
    public void setModuleKey(String moduleKey) { this.moduleKey = moduleKey; }
    public boolean isEnabled() { return isEnabled; }
    public void setEnabled(boolean enabled) { isEnabled = enabled; }
    public Map<String, Object> getConfigLimits() { return configLimits; }
    public void setConfigLimits(Map<String, Object> configLimits) { this.configLimits = configLimits; }
}
