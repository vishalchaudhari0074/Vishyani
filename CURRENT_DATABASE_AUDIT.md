# Current Database Audit — Suto Cafe (`Cafora` Copy)

**Audit Target:** `supabase/schema.sql` (424 lines), `supabase/update_menu_and_categories.sql` (140 lines), and `src/services/*.ts`  
**Audit Date:** December 6, 2026  
**Verification Note:** Audited directly from local SQL scripts and frontend service queries. Remote/live production Supabase state was deliberately NOT queried or modified (per Phase 0 isolation rules).

---

## 1. Current Database Inventory

The existing database uses PostgreSQL (`public` schema) with the `pgcrypto` extension (`gen_random_uuid()`), **11 tables**, **0 custom PostgreSQL functions**, **0 triggers**, **0 secondary `CREATE INDEX` statements**, **0 `CHECK` constraints**, **0 Supabase Storage buckets**, and **40+ wide-open RLS policies** granting `USING (true)` / `WITH CHECK (true)` to `public`.

### Existing ER Diagram (Verified from `supabase/schema.sql`)

```mermaid
erDiagram
    categories ||--o{ menu_items : "has items (ON DELETE CASCADE)"
    orders ||--o{ order_items : "contains (ON DELETE CASCADE)"
    menu_items ||--o{ order_items : "referenced by (ON DELETE SET NULL)"
    rewards ||--o{ reward_activities : "defines steps (ON DELETE CASCADE)"
    rewards ||--o{ customer_rewards : "tracks progress (ON DELETE SET NULL)"
    rewards ||--o{ reward_verification_requests : "receives claims (ON DELETE SET NULL)"
    rewards ||--o{ reward_stamp_history : "logs stamps (ON DELETE SET NULL)"
    rewards ||--o{ reward_redemptions : "logs redemptions (ON DELETE SET NULL)"
    reward_verification_requests ||--o{ reward_stamp_history : "verified into (ON DELETE SET NULL)"

    categories {
        uuid id PK
        text name UK
        text icon
        int display_order
        timestamptz created_at
    }
    menu_items {
        uuid id PK
        uuid category_id FK
        text name
        text description
        decimal price
        text image_url
        boolean is_veg
        boolean is_available
        timestamptz created_at
    }
    tables {
        uuid id PK
        int table_number UK
        text status
        timestamptz created_at
    }
    orders {
        uuid id PK
        text order_number UK
        int table_number
        text customer_name
        text customer_phone
        decimal total_amount
        text status
        timestamptz created_at
    }
    order_items {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        text item_name
        decimal unit_price
        int quantity
        decimal subtotal
    }
    rewards {
        uuid id PK
        text name
        text description
        int required_visits
        timestamptz expiry_date
        boolean is_active
    }
    reward_activities {
        uuid id PK
        uuid reward_id FK
        int visit_number
        text activity_type
        text title
        text external_url
        boolean is_active
    }
    customer_rewards {
        uuid id PK
        text customer_phone UK
        text customer_name
        uuid reward_id FK
        int current_visit_count
        int current_stamp_count
        int cycle_number
        text status
    }
    reward_verification_requests {
        uuid id PK
        text customer_phone
        text customer_name
        uuid reward_id FK
        text order_id
        int visit_number
        int cycle_number
        text activity_type
        text request_status
        text rejection_reason
        timestamptz submitted_at
        timestamptz verified_at
        text verified_by
    }
    reward_stamp_history {
        uuid id PK
        text customer_phone
        uuid reward_id FK
        text order_id
        uuid request_id FK
        int visit_number
        int stamp_number
        int cycle_number
        text action
        text approved_by
        timestamptz created_at
    }
    reward_redemptions {
        uuid id PK
        text customer_phone
        uuid reward_id FK
        int cycle_number
        timestamptz redeemed_at
        text redeemed_by
    }
```

---

## 2. Table-by-Table Audit & Multi-Tenant Classification

### Finding DB-01: Single-Tenant `categories` & `menu_items` with Dangerous `ON DELETE CASCADE`
- **File Name:** `supabase/schema.sql` (lines 8–27), `supabase/update_menu_and_categories.sql` (lines 19–118)
- **Current Implementation:**
  - `categories`: `id (UUID PK)`, `name (TEXT NOT NULL UNIQUE)`, `icon`, `display_order`, `created_at`.
  - `menu_items`: `id (UUID PK)`, `category_id (FK -> categories.id ON DELETE CASCADE)`, `name`, `description`, `price (DECIMAL(10,2))`, `image_url`, `is_veg`, `is_available`, `created_at`.
- **Existing Problem:**
  1. No `franchise_id` or `cafe_id` — only one global menu exists.
  2. `categories.name` has a global `UNIQUE` constraint, preventing Cafe A and Cafe B from both having a `"Burgers"` category.
  3. `ON DELETE CASCADE` on `menu_items.category_id` allows direct SQL/API category deletion to wipe all items; no `CHECK (price > 0)` constraint; no index on `menu_items(category_id)`; schema drift between `schema.sql` (14 categories) and `menuData.ts` (17 categories).
- **Proposed Change:** Make both tables **cafe-specific** (`cafe_id` + `franchise_id` composite FK consistency, soft-delete `archived_at` / `is_active`, `UNIQUE (cafe_id, LOWER(name))` where not archived, `ON DELETE RESTRICT` on `menu_items.category_id`, `CHECK (price > 0)`, and composite indexes).
- **Risk of Modification:** High — affects menu loading, category CRUD, item CRUD, and `order_items.menu_item_id` FK.
- **Dependencies:** `menuService.ts`, `useMenuData.ts`, `MenuPage.tsx`, `AdminDashboardPage.tsx`, `CategoryEditorModal.tsx`, `MenuItemEditorModal.tsx`, `order_items`.
- **Testing Requirements:** DB tests verifying duplicate category names allowed across different cafes but blocked within the same cafe; negative price rejected; category with items cannot be deleted via SQL.

### Finding DB-02: Hardcoded 10-Row `tables` Without Tokens or Multi-Cafe Scope
- **File Name:** `supabase/schema.sql` (lines 30–35, 251–255)
- **Current Implementation:** `tables` has `id (UUID PK)`, `table_number (INT NOT NULL UNIQUE)`, `status (TEXT DEFAULT 'Available')`, `created_at`, seeded with tables `1..10`.
- **Existing Problem:**
  1. `table_number` is globally unique (`UNIQUE (table_number)`), making it impossible for Cafe A and Cafe B to both have Table 1.
  2. No `table_name`/`label`, `capacity`, `is_active`, `archived_at`, or `cafe_id`/`franchise_id`.
  3. No separate `qr_codes` table or cryptographic `qr_token` — QR URLs rely purely on predictable `?table=1..10`.
  4. No `CHECK (status IN ('Available', 'Occupied', 'Inactive'))` or status sync trigger.
- **Proposed Change:** Replace with **cafe-specific** `cafe_tables` (`id`, `franchise_id`, `cafe_id`, `table_number`, `table_name`, `capacity`, `status`, `is_active`, `archived_at`) and `qr_codes` (`id`, `franchise_id`, `cafe_id`, `table_id`, `qr_token` high-entropy unique token, `is_active`, `revoked_at`, `revoked_by`, `version`, `design_config`). Enforce table count limits from the assigned franchise model via DB trigger/RPC.
- **Risk of Modification:** High — central to Phase 3 (Dynamic Table & QR Management) and order placement.
- **Dependencies:** `useTable.ts`, `QRCodesPage.tsx`, `TableQRCard.tsx`, `orderService.ts`, `orders`.
- **Testing Requirements:** DB & RLS tests verifying token lookup maps strictly to `(cafe_id, table_id)`, revoked tokens reject new orders while keeping old orders intact, and two cafes can both have Table 1.

### Finding DB-03: Unscoped `orders` & `order_items` Without Tenant IDs, FKs, or Indexes
- **File Name:** `supabase/schema.sql` (lines 38–58)
- **Current Implementation:**
  - `orders`: `id`, `order_number (UNIQUE)`, `table_number (INT, no FK!)`, `customer_name`, `customer_phone`, `total_amount`, `status`, `created_at`.
  - `order_items`: `id`, `order_id (FK -> orders ON DELETE CASCADE)`, `menu_item_id (FK -> menu_items ON DELETE SET NULL)`, `item_name`, `unit_price`, `quantity`, `subtotal`.
- **Existing Problem:**
  1. No `franchise_id`, `cafe_id`, `table_id` FK, or `qr_code_id` FK — `orders.table_number` is a loose integer with no referential link.
  2. `order_number` is globally unique without cafe scoping; `status` has no `CHECK` constraint; `quantity` and `total_amount` lack `CHECK (> 0 / >= 0)` constraints.
  3. Zero explicit indexes on `orders(created_at)`, `orders(customer_phone)`, `orders(table_number, status)`, or `order_items(order_id)` — every poll and customer order lookup triggers sequential scans.
  4. `ON DELETE CASCADE` on `order_items` + client `clearAllOrders()` risks wiping historical revenue records.
- **Proposed Change:** Make both **cafe-specific** (`franchise_id`, `cafe_id`, `table_id ON DELETE SET NULL`, `table_number_snapshot`, `qr_code_id ON DELETE SET NULL`, `subtotal`, `total_amount`, `notes`, `updated_at`), add `CHECK` constraints (`quantity > 0`, `unit_price >= 0`, `total_amount >= 0`, valid status enum), add composite tenant indexes `(cafe_id, created_at DESC)`, `(cafe_id, status)`, `(cafe_id, customer_phone)`, `(order_id)`, and move order creation into `create_order` RPC computing authoritative prices from `menu_items`.
- **Risk of Modification:** High — impacts customer ordering, tracking, admin live orders, history, table occupancy, and sales reports.
- **Dependencies:** `orderService.ts`, `salesReportService.ts`, `MenuPage.tsx`, `OrdersPage.tsx`, `AdminDashboardPage.tsx`, `OrderDetailsModal.tsx`, `SalesReportTab.tsx`.
- **Testing Requirements:** Integrity tests for table deletion preserving historical orders (`table_id -> NULL`, `table_number_snapshot` preserved), price tampering rejection, and concurrent order numbering.

### Finding DB-04: Global Single-Cafe Loyalty Tables (`rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions`)
- **File Name:** `supabase/schema.sql` (lines 61–136, 378–424)
- **Current Implementation:** All 6 reward tables operate globally without `cafe_id` or `franchise_id`. `customer_rewards.customer_phone` is globally `UNIQUE`, meaning a customer has only one loyalty record across the entire database. `order_id` in `reward_verification_requests` and `reward_stamp_history` is plain `TEXT` with no FK.
- **Existing Problem:**
  1. Cafe A and Cafe B cannot run independent reward campaigns, visit counts, or social links.
  2. `customer_rewards` global `UNIQUE(customer_phone)` breaks multi-cafe loyalty isolation.
  3. Missing unique partial index preventing concurrent duplicate `PENDING` requests or duplicate `APPROVED` claims for the same `(cafe_id, customer_phone, cycle_number, visit_number)`.
  4. Missing indexes on `reward_verification_requests(customer_phone)`, `(request_status)`, `(submitted_at)` and `reward_stamp_history(customer_phone)`.
- **Proposed Change:** Scope all 6 reward tables to **cafe-specific** (`franchise_id`, `cafe_id` with composite FK integrity). Change `customer_rewards` uniqueness to `UNIQUE (cafe_id, reward_id, customer_phone)` (or `(cafe_id, customer_phone)` per active campaign). Add optional `order_uuid` FK alongside `order_number_snapshot`, add `CHECK` constraints, and enforce claim/approve/reject/redeem transitions in transactional `SECURITY DEFINER` RPCs with `SELECT ... FOR UPDATE`.
- **Risk of Modification:** High — must preserve existing 5-stamp / multi-cycle / approval / redemption business rules verbatim.
- **Dependencies:** `rewardService.ts`, `RewardsPage.tsx`, `RewardsAdminTab.tsx`.
- **Testing Requirements:** Concurrency tests for double-approval prevention, cross-cafe reward isolation, and cycle advancement (`Cycle N -> Cycle N+1`).

### Finding DB-05: Destructive Seed Block & Missing Auth/Tenant/Audit Tables
- **File Name:** `supabase/schema.sql` (lines 258–260)
- **Current Implementation:** `schema.sql` executes `DELETE FROM public.order_items; DELETE FROM public.menu_items; DELETE FROM public.categories;` before inserting seed data, and has no tables for users/profiles, roles, franchises, franchise models, feature modules, cafes, cafe settings, notifications, or activity logs.
- **Existing Problem:**
  1. Re-running `schema.sql` destroys order line items and resets menu UUIDs.
  2. No multi-tenant hierarchy (`Master Admin -> Franchise Admin -> Cafe Admin -> Staff`) exists in the database.
- **Proposed Change:** Design an entirely new, cleanly numbered `supabase/migrations/01..22` suite for the **new** Supabase project with zero destructive reset statements in migrations, adding `profiles`, `user_roles`, `franchises`, `franchise_members`, `franchise_models`, `feature_modules`, `plan_features`, `cafes`, `cafe_members`, `cafe_settings`, `cafe_tables`, `qr_codes`, `notifications`, and `activity_logs`.
- **Risk of Modification:** Low (since built from scratch on a brand-new Supabase project; original DB untouched).
- **Dependencies:** All Phase 4 SQL migrations and Phase 5 auth/RLS.
- **Testing Requirements:** Fresh migration execution on new Supabase project + idempotency & verification SQL (`22_database_verification.sql`).

### Finding DB-06: Wide-Open Public CRUD RLS Policies Across All 11 Tables
- **File Name:** `supabase/schema.sql` (lines 139–249)
- **Current Implementation:** RLS is enabled on all 11 tables, but 40+ policies grant `SELECT`, `INSERT`, `UPDATE`, and `DELETE` with `USING (true)` and `WITH CHECK (true)` to `public` (both `anon` and `authenticated`).
- **Existing Problem:** Complete absence of tenant or role authorization in PostgreSQL. Any anonymous user with the `anon` key has unrestricted CRUD access to all data.
- **Proposed Change:** Replace with strict role- and membership-scoped RLS policies + `SECURITY DEFINER` RPCs for anonymous customer flows (menu lookup by QR token, order creation, phone-scoped order tracking, reward status/claim submission).
- **Risk of Modification:** Critical — every frontend service must switch from raw PostgREST table mutations to authenticated JWT sessions / RPCs where appropriate.
- **Dependencies:** Supabase Auth, `profiles`/`franchise_members`/`cafe_members`, all service files.
- **Testing Requirements:** Direct PostgreSQL/PostgREST RLS penetration tests as `anon`, `staff`, `cafe_admin`, `franchise_admin`, and `master_admin` verifying zero cross-tenant or unauthorized access.

---

## 3. Target Table Ownership Classification (Single-Tenant -> Multi-Tenant)

| Existing Table | Target Classification | New Tenant Columns / Parent | Notes |
|---|---|---|---|
| *(New)* `profiles`, `user_roles` | **Platform-Level** | `auth.users(id)` | Global user identity & platform role (`master_admin`, etc.) |
| *(New)* `franchise_models`, `feature_modules`, `plan_features` | **Platform-Level (Master Admin)** | Controlled by `master_admin` | Configurable models, module toggles, cafe/table limits |
| *(New)* `franchises`, `franchise_members` | **Franchise-Level** | `franchise_models(id)` | Independent franchises, branding, status, Franchise Admins |
| *(New)* `cafes`, `cafe_members`, `cafe_settings` | **Cafe-Level (Franchise-owned)** | `franchises(id)` | Independent cafes, public code, WhatsApp, hours, branding, Cafe Admins & Staff |
| `tables` -> `cafe_tables` + `qr_codes` | **Cafe-Specific** | `(franchise_id, cafe_id)` | Dynamic tables + revocable opaque QR tokens |
| `categories` | **Cafe-Specific** | `(franchise_id, cafe_id)` | Per-cafe unique category names; soft-archive |
| `menu_items` | **Cafe-Specific** | `(franchise_id, cafe_id, category_id)` | `ON DELETE RESTRICT` on category; price `CHECK (> 0)` |
| `orders`, `order_items` | **Cafe-Specific** | `(franchise_id, cafe_id, table_id, qr_code_id)` | Server-verified totals; `table_id ON DELETE SET NULL` |
| `rewards`, `reward_activities` | **Cafe-Specific** | `(franchise_id, cafe_id)` | Independent campaigns & dynamic visit tasks per cafe |
| `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions` | **Cafe-Specific** | `(franchise_id, cafe_id, reward_id)` | Per-cafe customer loyalty cycles & audit trail |
| *(New)* `notifications`, `activity_logs` | **Multi-Level Tenant-Scoped** | Optional `franchise_id` / `cafe_id` | Live alerts & immutable admin audit trail |
