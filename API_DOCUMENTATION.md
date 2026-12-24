# API & RPC Documentation (`Cafora`)

`Cafora` communicates with PostgreSQL through Supabase PostgREST, `SECURITY DEFINER` RPCs (`15_database_functions.sql`), Supabase Realtime, and the `admin-provision-user` Edge Function (`supabase/functions/admin-provision-user/index.ts`).

---

## 1. Public Customer RPCs (Anon-Callable)

| RPC Function | Arguments | Behavior & Server Validation |
|---|---|---|
| `resolve_qr_menu_context` | `p_cafe_public_code TEXT`, `p_table_token TEXT` | Validates active franchise, cafe, table, and unrevoked `qr_codes` row; increments `scan_count`; returns cafe branding, `cafe_settings`, active table info, effective features, active categories, and available menu items. |
| `create_order` | `p_cafe_public_code`, `p_table_token`, `p_customer_name`, `p_customer_phone`, `p_items JSONB`, `p_notes`, `p_source` | Validates active QR token (`is_active = TRUE`), normalizes phone (`normalize_indian_phone`), fetches authoritative `menu_items.price` from DB, rejects unavailable/cross-cafe items, computes `total_amount` on server, inserts `orders` + `order_items` + `notifications`. |
| `get_customer_orders` | `p_cafe_public_code`, `p_table_token`, `p_customer_phone` | Returns cafe-scoped and phone-scoped orders with nested `order_items` (supports live customer order tracking & ready alerts without exposing other customers' rows). |
| `get_customer_reward_profile` | `p_cafe_public_code`, `p_table_token`, `p_customer_phone` | Checks cafe `rewards` feature flag; returns active reward campaign, dynamic `reward_activities`, customer stamp card (`customer_rewards`), requests, and stamp history. |
| `submit_reward_claim` | `p_cafe_public_code`, `p_table_token`, `p_customer_name`, `p_customer_phone`, `p_activity_id`, `p_visit_number`, `p_proof_handle`, `p_notes` | Validates active cafe + rewards module + dynamic activity row; enforces `PENDING` duplicate guards and stores claim. |

---

## 2. Authenticated Admin RPCs

| RPC Function | Authorized Roles | Behavior |
|---|---|---|
| `get_my_auth_context()` | Any active authenticated user | Returns profile, `primary_role`, `is_master_admin`, `franchises[]`, `cafes[]` with computed feature maps and `permissions`. |
| `update_order_status(p_order_id, p_new_status)` | Cafe member (`orders`) / Franchise Admin / Master Admin | Updates order status (and timestamps); triggers `tg_sync_table_occupancy`. |
| `approve_reward_claim(p_request_id)` | Cafe member (`rewards`) | Marks claim `APPROVED`, increments `current_stamp_count`, records `reward_stamp_history`. |
| `reject_reward_claim(p_request_id, p_reason)` | Cafe member (`rewards`) | Marks claim `REJECTED` with reason and audit history. |
| `redeem_customer_reward(p_customer_reward_id)` | Cafe member (`rewards`) | Logs `reward_redemptions` row, increments cycle, resets stamps for next reward cycle. |
| `create_cafe_table(p_cafe_id, p_table_number, p_table_name, p_capacity)` | Cafe member (`tables`) / Franchise Admin | Enforces table quota trigger & creates initial `qr_codes` token (`qr_version = 1`). |
| `regenerate_table_qr(p_table_id)` | Cafe member (`qr`) / Franchise Admin | Revokes old QR token (`is_active = FALSE, revoked_at = NOW()`) and mints a new active `qr_token` (`qr_version + 1`). |
| `revoke_table_qr(p_qr_id)` | Cafe member (`qr`) / Franchise Admin | Immediately invalidates a printed QR token without deleting the table or past orders. |
| `archive_cafe_table(p_table_id, p_force)` | Cafe member (`tables`) / Franchise Admin | Checks active orders (`Pending`/`Preparing`/`Ready`/`Served`); returns conflict warning unless `p_force = TRUE`; preserves historical orders (`table_id` nullable). |
| `get_master_dashboard_analytics()` | `master_admin` | Returns aggregated non-PII platform metrics & franchise performance rows. |
| `get_franchise_dashboard_analytics(p_franchise_id)` | `franchise_admin` (owner) / `master_admin` | Returns cafe-wise revenue/order counts and popular items within `p_franchise_id`. |

---

## 3. Edge Function (`supabase/functions/admin-provision-user/index.ts`)

`POST /functions/v1/admin-provision-user` with `Authorization: Bearer <admin_jwt>`:
- Supports `action`: `create_franchise_admin`, `create_cafe_admin`, `create_staff`, `reset_user_password`, `set_user_active`, `trigger_password_reset_email`.

---

## 4. Frontend Service Modules (`src/services/`)

- `authService.ts`: `loginWithEmailPassword`, `fetchMyAuthContext`, `logoutAdmin`, `requestPasswordReset`, `updateCurrentUserPassword`, `provisionAdminUser`
- `masterService.ts`: Master analytics, feature modules, franchise models CRUD, franchises CRUD
- `franchiseService.ts`: Franchise analytics, franchise cafes CRUD (`saveCafe` intersects feature config with model features)
- `tableQrService.ts`: Dynamic tables CRUD, `regenerateTableQr`, `revokeTableQr`, `archiveCafeTable`
- `cafeSettingsService.ts`: `cafe_settings`, cafe profile/branding, staff permissions, activity logs
- `menuService.ts`, `orderService.ts`, `rewardService.ts`, `salesReportService.ts`
