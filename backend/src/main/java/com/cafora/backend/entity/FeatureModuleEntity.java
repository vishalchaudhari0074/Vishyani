package com.cafora.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "feature_modules", schema = "public")
public class FeatureModuleEntity {

    @Id
    @Column(name = "module_key")
    private String moduleKey;

    @Column(nullable = false)
    private String name;

    private String description;

    @Column(nullable = false)
    private String category = "general";

    @Column(name = "is_globally_enabled", nullable = false)
    private boolean isGloballyEnabled = true;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private Instant updatedAt;

    public String getModuleKey() { return moduleKey; }
    public String getName() { return name; }
    public String getDescription() { return description; }
    public String getCategory() { return category; }
    public boolean isGloballyEnabled() { return isGloballyEnabled; }
    public void setGloballyEnabled(boolean globallyEnabled) { isGloballyEnabled = globallyEnabled; }
    public int getSortOrder() { return sortOrder; }
}
