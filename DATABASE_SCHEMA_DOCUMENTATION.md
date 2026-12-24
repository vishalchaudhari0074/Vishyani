# Database Schema Documentation (`Cafora`)

**Migration Location:** `supabase/migrations/01_extensions_and_enums.sql` through `22_database_verification.sql`  
**Total Tables:** 24 (`public` schema)  
**Total Custom Enums:** 8 (`public` schema)  
**RLSEnabled:** All 24 tables (`17_enable_rls.sql`)

---

## 1. Custom PostgreSQL Enums (`01_extensions_and_enums.sql`)

1. `public.app_role`: `'master_admin' | 'franchise_admin' | 'cafe_admin' | 'staff'`
2. `public.entity_status`: `'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'ARCHIVED'`
3. `public.table_status`: `'Available' | 'Occupied' | 'Inactive'`
4. `public.order_status`: `'Pending' | 'Preparing' | 'Ready' | 'Served' | 'Completed' | 'Cancelled'`
5. `public.reward_activity_type`: `'GOOGLE_REVIEW' | 'INSTAGRAM_FOLLOW' | 'YOUTUBE_SUBSCRIBE' | 'VISIT_CHECKIN'`
6. `public.reward_request_status`: `'PENDING' | 'APPROVED' | 'REJECTED'`
7. `public.customer_reward_status`: `'ACTIVE' | 'REWARD_EARNED' | 'REDEEMED'`
8. `public.reward_action_type`: `'CLAIM_SUBMITTED' | 'STAMP_APPROVED' | 'CLAIM_REJECTED' | 'REWARD_REDEEMED' | 'CYCLE_RESET'`

---

## 2. Entity Relationship Summary (24 Tables)

### Platform & Identity (`02_profiles_and_user_roles.sql`)
- **`profiles`**: `id` (PK -> `auth.users`), `email`, `full_name`, `phone`, `is_active`, `suspended_reason`, `created_at`, `updated_at`.
- **`user_roles`**: `id` (PK), `user_id` (FK -> `profiles`), `role` (`app_role`), `is_active`, `created_at`, `updated_at`.

### Franchise Models & Entitlements (`03_franchise_models_and_features.sql`)
- **`franchise_models`**: `id`, `code` (unique), `name`, `description`, `max_cafes`, `max_tables_per_cafe`, `is_active`, `is_system`, `sort_order`.
- **`feature_modules`**: `module_key` (PK), `name`, `description`, `category`, `is_globally_enabled`, `sort_order`.
- **`plan_features`**: `id`, `model_id` (FK -> `franchise_models`), `module_key` (FK -> `feature_modules`), `is_enabled`.

### Tenants & Memberships (`04_franchises.sql`, `05_cafes_and_cafe_members.sql`, `06_cafe_settings.sql`)
- **`franchises`**: `id`, `franchise_code` (unique), `name`, `model_id` (FK -> `franchise_models`), `status` (`entity_status`), `logo_url`, contact fields, `feature_overrides` (JSONB), `archived_at`.
- **`franchise_members`**: `id`, `franchise_id` (FK -> `franchises`), `user_id` (FK -> `profiles`), `role`, `is_active`, unique `(franchise_id, user_id)`.
- **`cafes`**: `id`, `franchise_id` (FK -> `franchises`), composite unique `(franchise_id, id)`, `cafe_code` (unique), `public_code` (unique), `name`, `status` (`entity_status`), `max_tables`, `feature_config` (JSONB), branding/WhatsApp/hours/timezone fields, `archived_at`.
- **`cafe_members`**: `id`, `franchise_id`, `cafe_id` (composite FK -> `cafes`), `user_id` (FK -> `profiles`), `role` (`cafe_admin` | `staff`), `permissions` (JSONB), `is_active`.
- **`cafe_settings`**: `id`, `franchise_id`, `cafe_id` (unique FK -> `cafes`), branding headlines, colors, alarm sound toggle, QR banner customization, loyalty toggle.

### Dynamic Tables & Tokenized QR Codes (`07_cafe_tables_and_qr_codes.sql`)
- **`cafe_tables`**: `id`, `franchise_id`, `cafe_id`, `table_number`, `table_name`, `capacity`, `status` (`table_status`), `is_active`, `archived_at`. Partial unique index guarantees one active `table_number` per `cafe_id`.
- **`qr_codes`**: `id`, `franchise_id`, `cafe_id`, `table_id` (FK -> `cafe_tables`), `qr_token` (unique unguessable hex/UUID token), `qr_version`, `is_active`, `scan_count`, `last_scanned_at`, `revoked_at`. Partial unique index guarantees one active QR token per `table_id`.

### Menu & Orders (`08_categories_and_menu_items.sql`, `09_orders_and_order_items.sql`)
- **`categories`**: `id`, `franchise_id`, `cafe_id`, `name`, `icon`, `sort_order`, `is_active`.
- **`menu_items`**: `id`, `franchise_id`, `cafe_id`, `category_id` (FK -> `categories`), `name`, `description`, `price` (CHECK `>= 0`), `image_url`, `is_veg`, `is_available`, `sort_order`.
- **`orders`**: `id`, `franchise_id`, `cafe_id`, `table_id` (FK -> `cafe_tables` `ON DELETE SET NULL`), `table_number` (snapshot), `order_number`, `customer_name`, `customer_phone`, `total_amount`, `status` (`order_status`), `notes`, `source`, `created_at`.
- **`order_items`**: `id`, `franchise_id`, `cafe_id`, `order_id` (FK -> `orders`), `menu_item_id`, `item_name`, `unit_price`, `quantity` (CHECK `> 0`), `line_total`.

### Rewards, Notifications & Audit (`10`..`13`)
- **`rewards`**, **`reward_activities`**, **`customer_rewards`**, **`reward_verification_requests`**, **`reward_stamp_history`**, **`reward_redemptions`** (all normalized with `franchise_id` + `cafe_id`).
- **`notifications`** (cafe-scoped order/reward alerts), **`activity_logs`** (cross-tier audit trail).

---

## 3. Database Triggers (`16_database_triggers.sql`)

| Trigger Name | Table | Function | Purpose |
|---|---|---|---|
| `trg_*_updated_at` | All mutable tables | `tg_set_updated_at()` | Automatically maintains `updated_at` |
| `trg_cafes_create_settings` | `cafes` | `tg_create_default_cafe_settings()` | Creates 1:1 `cafe_settings` row automatically |
| `trg_cafes_enforce_quota` | `cafes` | `tg_enforce_max_cafes()` | Blocks creating active cafes above `franchise_models.max_cafes` |
| `trg_cafe_tables_enforce_quota` | `cafe_tables` | `tg_enforce_max_tables()` | Blocks creating active tables above `cafes.max_tables` / model cap |
| `trg_orders_sync_table_occupancy` | `orders` | `tg_sync_table_occupancy()` | Sets table `Occupied` on active orders and resets to `Available` when none remain |
