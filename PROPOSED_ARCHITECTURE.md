# Proposed Multi-Franchise & Multi-Cafe SaaS Architecture

**Target Project:** `c:\Users\visha\Desktop\Project\Project 1\Cafora` (New Supabase + New Vercel Deployment)  
**Date:** December 6, 2026  
**Status:** Phase 1 Architecture Proposal — Pending User Approval Before Implementation

---

## 1. Architectural Goals & Design Principles

1. **Zero Impact on Original System:** All development, SQL migrations, environment variables, Supabase project, and Vercel deployment are 100% separate from the original Suto Cafe project.
2. **Three-Level Administrative Hierarchy (+ Optional Permissioned Staff):**
   - **Level 1 — Master Admin (`master_admin`):** Platform owner; manages Franchise Models, Feature Modules, Franchises, Franchise Admins, global non-PII analytics, and platform notifications.
   - **Level 2 — Franchise Admin (`franchise_admin`):** Owns a single franchise; creates/manages Cafes within their franchise, assigns Cafe Admins, configures permitted features (subset of their franchise model), and views franchise-wide cafe analytics.
   - **Level 3 — Individual Cafe Admin / Owner (`cafe_admin`) & Staff (`staff`):** Manages only their single assigned cafe; retains 100% of existing Suto Cafe admin capabilities (live orders + alarm, table occupancy, dynamic QR management, menu/category CRUD, rewards, order history, sales reports + Excel/PDF exports, branding, WhatsApp config, staff permissions).
3. **Database-Enforced Multi-Tenancy & Feature Gating:** Tenant boundaries and plan/model limits (max cafes, max tables, module access) are enforced inside PostgreSQL RLS policies, triggers, and `SECURITY DEFINER` RPCs—never merely hidden in React UI.
4. **Preserved Customer Experience:** Existing mobile-first `.app-shell` ordering UX, 5-stage live tracking, Ready popup, WhatsApp dispatch, and multi-cycle rewards remain visually faithful while becoming dynamically tenant-scoped and token-secured.

---

## 2. Role Hierarchy & Routing Flow

Matches the proposed architecture flowchart (`Login Page` -> `Master Admin` / `Franchise Admin` / `Individual Cafe Admin`):

```mermaid
flowchart TD
    Start(["User / Customer Entry"]) --> RouteCheck{"URL Path?"}
    RouteCheck -->|"/menu/:cafeCode/:tableToken"| QRResolve["RPC: resolve_qr_menu_context(cafeCode, tableToken)"]
    QRResolve -->|"Valid Active Token, Table, Cafe & Franchise"| CustomerApp["Customer MenuPage (Cafe-Scoped Theme, Menu, Cart, Orders, Rewards)"]
    QRResolve -->|"Revoked / Invalid / Suspended"| InvalidScreen["Invalid / Unavailable Table Screen"]

    RouteCheck -->|"/login or / or /master or /franchise or /cafe"| AuthCheck{"Supabase Auth Session + Active Profile?"}
    AuthCheck -->|"No"| LoginPage["Unified Login Page (+ Password Reset)"]
    AuthCheck -->|"Yes: get_my_auth_context()"| RoleDispatch{"Verified DB Role?"}
    RoleDispatch -->|"master_admin"| MasterDash["/master — Master Admin Dashboard"]
    RoleDispatch -->|"franchise_admin"| FranchiseDash["/franchise — Franchise Admin Dashboard"]
    RoleDispatch -->|"cafe_admin / staff"| CafeDash["/cafe — Individual Cafe Admin Dashboard (+ /cafe/qr)"]
```

### Key Conflict Resolution with Existing Behavior
- **Conflict 1 — Root `/` Behavior:** Currently, `/` without `?table=` opens the Cafe Admin login/dashboard. In the multi-tenant SaaS, `/` should open the unified Login Page (or auto-redirect an authenticated user to `/master`, `/franchise`, or `/cafe` based on their verified DB role). Legacy `/?table=1..10` will no longer bypass token security; instead, QR codes use `/menu/{cafe-public-code}/{table-token}` (with an optional dev-only demo route if explicitly enabled in non-production).
- **Conflict 2 — `localStorage` Offline Order Fallback (`MenuPage.tsx:168`):** Previously, `MenuPage` ignored DB write failures and showed `OrderConfirmation`. Per Phase 11, orders must receive an accurate server success/failure response (`create_order` RPC). `localStorage` may cache read-only menu/profile preferences per `cafeId`, but must NEVER falsely confirm an unpersisted order.
- **Conflict 3 — `clearAllOrders()` Global Wipe:** Previously, "Clear All Orders" in Today's Orders deleted every historical row across all dates. In the new platform, historical orders are protected audit/sales records; Today's tab will allow filtering/archiving/cancelling active orders without wiping historical revenue.
- **Conflict 4 — Hardcoded Rewards Visits 1–3 (`RewardsPage.tsx:431-594`):** Must be converted to render dynamic `reward_activities` from the database per cafe, preserving the exact visual card styles for `GOOGLE_REVIEW`, `INSTAGRAM_FOLLOW`, `INSTAGRAM_STORY`, and `VISIT_VERIFICATION`.

---

## 3. Target Database Architecture (`supabase/migrations/01..22`)

### Dependency-Ordered SQL File Plan

| Order | File | Purpose |
|---|---|---|
| 01 | `01_extensions_and_enums.sql` | Enable `pgcrypto`; define domain enums (`app_role`, `entity_status`, `table_status`, `order_status`, `reward_activity_type`, `reward_request_status`, `customer_reward_status`, `reward_action_type`) |
| 02 | `02_profiles_and_user_roles.sql` | `profiles` (linked to `auth.users`), `user_roles` (platform-level `master_admin` assignment), `is_active` / suspension flags |
| 03 | `03_franchises.sql` | `franchises` (code, name, logo, contact, address, status, `model_id`, feature overrides), `franchise_members` |
| 04 | `04_franchise_models_and_features.sql` | `franchise_models` (Basic/Standard/Premium/Enterprise/Custom), `feature_modules` (catalog), `plan_features` (module flags + `max_cafes`, `max_tables_per_cafe`, config JSON) |
| 05 | `05_cafes_and_cafe_members.sql` | `cafes` (`franchise_id`, `cafe_code`, `public_code`, name, logo, address, phone, `whatsapp_number`, opening hours, status), `cafe_members` (`cafe_admin`, `staff` + `permissions` JSONB) |
| 06 | `06_cafe_settings.sql` | `cafe_settings` (1:1 with `cafes`: theme colors, tagline, currency, QR card design config, feature overrides bounded by franchise model, order/notification preferences) |
| 07 | `07_cafe_tables_and_qr_codes.sql` | `cafe_tables` (dynamic tables per cafe, `table_number`, `table_name`, `capacity`, `status`, `is_active`, `archived_at`) and `qr_codes` (`qr_token` cryptographic URL-safe token, `is_active`, `revoked_at`, `version`) |
| 08 | `08_categories_and_menu_items.sql` | Cafe-scoped `categories` and `menu_items` with `(franchise_id, cafe_id)` composite FK integrity, `ON DELETE RESTRICT` on category, `CHECK (price > 0)` |
| 09 | `09_orders_and_order_items.sql` | Cafe-scoped `orders` (`table_id ON DELETE SET NULL`, `table_number_snapshot`, `qr_code_id`, server-generated `order_number` per cafe) and `order_items` (`CHECK (quantity > 0)`) |
| 10 | `10_rewards_and_reward_activities.sql` | Cafe-scoped `rewards` campaigns and `reward_activities` (`UNIQUE (reward_id, visit_number)`) |
| 11 | `11_customer_rewards_and_verification.sql` | Cafe-scoped `customer_rewards` (`UNIQUE (cafe_id, reward_id, customer_phone)`) and `reward_verification_requests` (partial unique index on 1 `PENDING` per cycle) |
| 12 | `12_reward_history_and_redemptions.sql` | Cafe-scoped `reward_stamp_history` and `reward_redemptions` |
| 13 | `13_notifications_and_activity_logs.sql` | `notifications` (multi-level operational alerts) and immutable `activity_logs` (actor, role, franchise_id, cafe_id, action, entity, metadata) |
| 14 | `14_indexes_and_constraints.sql` | Composite tenant indexes (`(cafe_id, created_at DESC)`, `(cafe_id, status)`, `(cafe_id, customer_phone)`, token lookup indexes) and cross-table `(franchise_id, cafe_id)` consistency constraints |
| 15 | `15_database_functions.sql` | Helper auth/membership/feature-check functions + `SECURITY DEFINER` RPCs (see Section 4) |
| 16 | `16_database_triggers.sql` | `updated_at` auto-touch, automatic `cafe_tables.status` sync on order insert/update/delete, table/cafe quota enforcement against `franchise_models`, and audit logging triggers |
| 17 | `17_enable_rls.sql` | `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on every table |
| 18 | `18_rls_policies.sql` | Strict role- and tenant-scoped policies (`master_admin`, `franchise_admin`, `cafe_admin`, `staff` with module permissions; zero unrestricted `USING (true)` policies) |
| 19 | `19_storage_policies.sql` | `cafe-assets` storage bucket + RLS policies scoped by `franchise_id/cafe_id` for logos and menu item images |
| 20 | `20_seed_master_admin_setup.sql` | Initial `feature_modules`, default `franchise_models` (Basic/Standard/Premium/Enterprise), and instructions/helper for bootstrapping the first `master_admin` |
| 21 | `21_seed_demo_data.sql` | Optional isolated demo seed (2 Franchises: Franchise A with 3 cafes, Franchise B with 2 cafes, dynamic tables/QRs, menus, rewards) for verification |
| 22 | `22_database_verification.sql` | Read-only SQL verification queries checking tables, indexes, constraints, RLS status, and tenant isolation |

> [!NOTE]
> **Cross-Table Tenant Consistency Pattern:** `cafes` defines `UNIQUE (franchise_id, id)`. Child tables (`cafe_settings`, `cafe_tables`, `qr_codes`, `categories`, `menu_items`, `orders`, `rewards`, etc.) store both `franchise_id` and `cafe_id` with a composite foreign key `FOREIGN KEY (franchise_id, cafe_id) REFERENCES public.cafes(franchise_id, id)`. This guarantees at the PostgreSQL engine level that a record's `cafe_id` and `franchise_id` can **never** disagree.

### Target Multi-Tenant ER Diagram

```mermaid
erDiagram
    franchise_models ||--o{ plan_features : "configures"
    feature_modules ||--o{ plan_features : "enabled in"
    franchise_models ||--o{ franchises : "assigned to"
    franchises ||--o{ franchise_members : "managed by"
    franchises ||--o{ cafes : "owns"
    cafes ||--|| cafe_settings : "configured by"
    cafes ||--o{ cafe_members : "managed by"
    cafes ||--o{ cafe_tables : "has tables"
    cafe_tables ||--o{ qr_codes : "has QR tokens"
    cafes ||--o{ categories : "has categories"
    categories ||--o{ menu_items : "contains"
    cafes ||--o{ orders : "receives"
    cafe_tables ||--o{ orders : "placed at (SET NULL)"
    qr_codes ||--o{ orders : "via token (SET NULL)"
    orders ||--o{ order_items : "contains"
    menu_items ||--o{ order_items : "snapshots"
    cafes ||--o{ rewards : "runs campaigns"
    rewards ||--o{ reward_activities : "defines steps"
    rewards ||--o{ customer_rewards : "tracks per customer"
    rewards ||--o{ reward_verification_requests : "claims"
    rewards ||--o{ reward_stamp_history : "stamp audit"
    rewards ||--o{ reward_redemptions : "redemptions"
```

---

## 4. Backend Boundary: RPCs & Supabase Edge Functions

Because Supabase is the platform backend, sensitive and multi-table operations will move into hardened `SECURITY DEFINER` PostgreSQL RPCs (with `SET search_path = public, pg_temp`, strict parameter validation, caller auth/role verification, and `REVOKE ALL ON FUNCTION ... FROM PUBLIC`) plus **Supabase Edge Functions** for privileged Auth user provisioning:

1. **Supabase Edge Functions (`supabase/functions/`):**
   - `admin-provision-user`: Uses `SUPABASE_SERVICE_ROLE_KEY` exclusively server-side (verified caller JWT = `master_admin` for Franchise Admins, or `franchise_admin` for Cafe Admins of their own franchise, or `cafe_admin` for Staff of their own cafe) to create Supabase Auth users, assign memberships, or trigger secure password resets / account suspensions without exposing service-role keys to the browser.
2. **PostgreSQL `SECURITY DEFINER` RPCs (`15_database_functions.sql`):**
   - **Customer Public RPCs (Anonymous / Token-Scoped):**
     - `resolve_qr_menu_context(p_cafe_public_code, p_table_token)`: Validates active franchise, active cafe, active table, active unrevoked QR code; returns cafe branding, settings, feature flags (e.g., `rewards_enabled`), active categories, and menu items.
     - `create_order(p_cafe_public_code, p_table_token, p_customer_name, p_customer_phone, p_items)`: Validates QR token & items, enforces rate limit, computes prices & total from `menu_items`, generates local-date cafe `order_number`, inserts `orders` + `order_items`, updates `cafe_tables.status = 'Occupied'`, logs notification.
     - `get_customer_orders(p_cafe_id, p_table_token, p_customer_phone)`: Returns only orders matching `(cafe_id, normalized_phone)`.
     - `get_customer_reward_profile(p_cafe_id, p_table_token, p_customer_phone)` & `submit_reward_claim(...)`: Validates `rewards` module enabled, enforces single `PENDING` claim per cycle, inserts claim atomically.
   - **Admin RPCs (JWT + Role + Tenant Membership + Feature Module Verified):**
     - `get_my_auth_context()`: Returns verified user profile, active status, platform role, franchise membership, cafe membership, staff permissions, and effective feature flags.
     - `update_order_status(p_order_id, p_new_status)`: Verifies caller belongs to `orders.cafe_id`, updates status, triggers table occupancy recalculation & activity log.
     - `approve_reward_claim(p_request_id)`, `reject_reward_claim(p_request_id, p_reason)`, `redeem_customer_reward(p_customer_reward_id)`: Locks rows (`FOR UPDATE`), verifies `rewards` module & cafe membership, atomically updates stamps/cycle/history/redemptions.
     - `regenerate_table_qr(p_table_id)` & `revoke_table_qr(p_qr_id)`: Generates high-entropy token (`encode(gen_random_bytes(16), 'hex')`), revokes prior token, preserves historical orders.
     - `get_master_dashboard_analytics()` & `get_franchise_dashboard_analytics(p_franchise_id)`: Returns aggregated order counts and sales totals without exposing customer PII (`customer_phone`).

---

## 5. Feature & Model Backend Enforcement

Every franchise links to a `franchise_model` (`Basic`, `Standard`, `Premium`, `Enterprise`, or custom models created by Master Admin), with `plan_features` defining:
- Boolean module flags: `qr_ordering`, `menu_management`, `order_management`, `rewards`, `sales_reports`, `advanced_qr_customization`, `advanced_analytics`, `multi_cafe_reporting`, `staff_management`, `custom_integrations`.
- Quantitative limits: `max_cafes`, `max_tables_per_cafe`.
- **Enforcement:**
  - `has_cafe_feature(p_cafe_id, p_feature_key)` SQL helper used inside RLS policies and RPCs.
  - Database triggers on `cafes` `INSERT` and `cafe_tables` `INSERT` enforce `max_cafes` and `max_tables_per_cafe`.
  - Franchise Admin can toggle features for their cafes **only within** the ceiling permitted by their Franchise's assigned model (enforced via DB check/trigger).

---

## 6. Frontend Architecture & Performance Optimization

1. **Code Splitting & Bundle Optimization:**
   - Lazy-load `MasterDashboardPage`, `FranchiseDashboardPage`, `CafeDashboardPage`, `QRCodesPage`, `AdminLoginPage`, `SalesReportTab`, and `RewardsAdminTab`.
   - Dynamically `import("exceljs")` and `import("jspdf")` only when an admin clicks Download Excel/PDF, cutting customer initial bundle size from ~2.01 MB down to lightweight customer-only code.
2. **Modular Dashboards:**
   - **Master Admin Shell (`/master`):** Overview KPIs, Franchises CRUD (create/edit/suspend/archive/assign model/assign admin/reset access), Franchise Models & Feature Matrix CRUD, Global Activity & Notifications.
   - **Franchise Admin Shell (`/franchise`):** Franchise KPIs, Cafes CRUD (create/edit/deactivate/archive/assign Cafe Admin/permitted feature toggles), Multi-Cafe Sales Comparison & Popular Items.
   - **Cafe Admin Shell (`/cafe`):** Preserves all 7 existing tabs + upgraded Dynamic Tables & QR Manager (`/cafe/qr`), Staff Management (with granular module permissions), Cafe Branding & WhatsApp Settings, and Activity Logs.
3. **Realtime & Network Efficiency:**
   - Replace 4s full-table `select("*")` polling with Supabase Realtime (`postgres_changes` filtered by `cafe_id=eq.<uuid>`) + visibility-aware delta/today-scoped refresh.

---

## 7. Data Isolation & Security Guarantees

- No frontend-only filtering: every PostgREST query is backed by PostgreSQL RLS policies verifying `auth.uid()`.
- Storage isolation: menu item images and cafe/franchise logos stored under `cafe-assets/{franchise_id}/{cafe_id}/...` with storage RLS validating tenant membership.
- Cross-tenant QR isolation: scanning Cafe A's QR token resolves strictly to Cafe A; submitting items from Cafe B to Cafe A's `create_order` RPC fails validation; revoking a QR token immediately rejects new orders while keeping past `orders` intact.
