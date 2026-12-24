package com.cafora.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "franchise_models", schema = "public")
public class FranchiseModelEntity {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(nullable = false, unique = true)
    private String name;

    private String description;

    @Column(name = "max_cafes", nullable = false)
    private int maxCafes = 1;

    @Column(name = "max_tables_per_cafe", nullable = false)
    private int maxTablesPerCafe = 10;

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    @Column(name = "is_system", nullable = false)
    private boolean isSystem = false;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private Instant updatedAt;

    public UUID getId() { return id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public int getMaxCafes() { return maxCafes; }
    public void setMaxCafes(int maxCafes) { this.maxCafes = maxCafes; }
    public int getMaxTablesPerCafe() { return maxTablesPerCafe; }
    public void setMaxTablesPerCafe(int maxTablesPerCafe) { this.maxTablesPerCafe = maxTablesPerCafe; }
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
    public boolean isSystem() { return isSystem; }
    public int getSortOrder() { return sortOrder; }
}
