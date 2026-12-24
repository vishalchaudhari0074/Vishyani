# Tenant Isolation Report (`Cafora`)

## 1. Tenant Hierarchy & Foreign-Key Enforcement

Every tenant-owned operational table stores both `franchise_id` and `cafe_id`, and references `cafes(franchise_id, id)` via composite foreign keys (defined across `05_cafes_and_cafe_members.sql` through `13_notifications_and_activity_logs.sql`):
- `cafe_settings`, `cafe_tables`, `qr_codes`
- `categories`, `menu_items`
- `orders`, `order_items`
- `rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions`
- `notifications`, `activity_logs`

Composite foreign keys prevent cross-franchise relational mismatch at the PostgreSQL constraint level (a row cannot pair `franchise_id = A` with `cafe_id` belonging to Franchise B).

---

## 2. Row Level Security (RLS) Design (`17_enable_rls.sql`, `18_rls_policies.sql`)

All 24 tables have `ENABLE ROW LEVEL SECURITY`. Authorization helper functions (`15_database_functions.sql`):
- `is_active_user(user_id)`
- `is_master_admin(user_id)`
- `is_franchise_admin(franchise_id, user_id)`
- `is_cafe_admin(cafe_id, user_id)`
- `is_cafe_member(cafe_id, user_id)`
- `has_cafe_permission(cafe_id, permission_key, user_id)`
- `has_franchise_feature(franchise_id, module_key)`
- `has_cafe_feature(cafe_id, module_key)`

Customer PII tables (`orders`, `order_items`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions`) have **zero** direct `anon` SELECT/INSERT/UPDATE/DELETE policies. Customers access only their own scoped data through `SECURITY DEFINER` RPCs guarded by `(cafePublicCode, tableToken)` or `(cafePublicCode, tableToken, customerPhone)`.

---

## 3. Storage Bucket Isolation (`19_storage_policies.sql`)

Bucket `cafe-assets`:
- Public read (`SELECT`) for rendering uploaded menu item images and cafe/franchise logos.
- Write/Delete restricted to authenticated active admins whose path prefix matches an authorized `franchise_id` or `cafe_id` folder path (`franchises/{franchise_id}/...` or `cafes/{cafe_id}/...`).

---

## 4. Client-Side Storage Isolation

- Customer profile (`src/utils/customerUtils.ts`) and Cart (`src/hooks/useCart.ts`) keys in `localStorage` include `cafeId` (and `tableId` for cart), eliminating cart or profile leakage when a customer visits two different cafes or tables.
- Admin session state is resolved strictly from Supabase JWT + `get_my_auth_context()`.

---

## 5. Verification Status

- **Verified locally (Mocked Vitest tests + TypeScript + Vite build):** `src/__tests__/tenantIsolationAndServices.test.ts` verified route parsing, feature-cap enforcement on cafe save, active-order archive warning/force behavior, fallback password rejection, and suspended login sign-out.
- **Database RLS verification script ready (`supabase/tests/rls_and_integrity_tests.sql`):** Tests `anon` zero-row visibility, duplicate `cafe_code`/`table_number` constraints, negative price rejection, and revoked QR order rejection. Requires execution against your newly provisioned Supabase database once migrations `01..21` are applied.
