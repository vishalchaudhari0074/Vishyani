# Master Database Setup Guide (`Cafora` Multi-Tenant Supabase Project)

> [!CAUTION]
> **NEVER run these migrations against the original production Suto Cafe Supabase project.**  
> Always provision a **brand-new Supabase project** first and run these scripts exclusively on the new project.

---

## 1. Prerequisites

1. Create a **new Supabase project** in the Supabase Dashboard.
2. Note your new project's:
   - `Project URL` (`VITE_SUPABASE_URL`)
   - `anon public key` (`VITE_SUPABASE_ANON_KEY`)
   - `service_role key` (for Supabase Edge Functions ONLY — **never** put in `.env.local` or `VITE_*`!)

---

## 2. Exact SQL Execution Order

Execute the files in `supabase/migrations/` in exact numerical order via the **Supabase SQL Editor** (or `supabase db push` / `psql`):

1. `01_extensions_and_enums.sql` — `pgcrypto` + 8 PostgreSQL enum types
2. `02_profiles_and_user_roles.sql` — `profiles` & platform `user_roles`
3. `03_franchise_models_and_features.sql` — `franchise_models`, `feature_modules`, `plan_features` *(ordered before `04_franchises.sql` so `franchises.model_id` FK resolves directly)*
4. `04_franchises.sql` — `franchises` & `franchise_members`
5. `05_cafes_and_cafe_members.sql` — `cafes` (with composite `(franchise_id, id)` key) & `cafe_members`
6. `06_cafe_settings.sql` — `cafe_settings` (1:1 cafe branding/QR config)
7. `07_cafe_tables_and_qr_codes.sql` — dynamic `cafe_tables` & revocable `qr_codes`
8. `08_categories_and_menu_items.sql` — cafe-scoped `categories` & `menu_items`
9. `09_orders_and_order_items.sql` — cafe-scoped `orders` & `order_items`
10. `10_rewards_and_reward_activities.sql` — cafe-scoped `rewards` & `reward_activities`
11. `11_customer_rewards_and_verification.sql` — `customer_rewards` & `reward_verification_requests`
12. `12_reward_history_and_redemptions.sql` — `reward_stamp_history` & `reward_redemptions`
13. `13_notifications_and_activity_logs.sql` — `notifications` & `activity_logs`
14. `14_indexes_and_constraints.sql` — performance indexes & partial unique invariants
15. `15_database_functions.sql` — hardened `SECURITY DEFINER` RPCs & authorization helpers
16. `16_database_triggers.sql` — `updated_at`, default settings, quota enforcement & table occupancy sync
17. `17_enable_rls.sql` — enables RLS on all 24 tables & configures `supabase_realtime`
18. `18_rls_policies.sql` — strict multi-tenant RLS policies (zero `USING (true)` policies)
19. `19_storage_policies.sql` — `cafe-assets` bucket & tenant-scoped storage policies
20. `20_seed_master_admin_setup.sql` — seeds 10 feature modules & 4 default franchise models
21. `21_seed_demo_data.sql` *(Optional)* — seeds Franchise A (2 cafes, 5 & 12 tables) and Franchise B (1 cafe, 8 tables)
22. `22_database_verification.sql` — read-only health & security verification suite

---

## 3. Bootstrapping Your First Master Admin

1. Open **Supabase Dashboard -> Authentication -> Users -> Add User** and create your Master Admin email & strong password (check **Auto Confirm User**).
2. Run the bootstrap SQL snippet in `20_seed_master_admin_setup.sql` (Section 4) with your Master Admin's email address to insert their `profiles` row and `user_roles` (`master_admin`) assignment.

---

## 4. Deploying the User Provisioning Edge Function

Deploy `supabase/functions/admin-provision-user` using the Supabase CLI:
```powershell
supabase functions deploy admin-provision-user
```
The Edge Function automatically receives `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in the Supabase Edge runtime and verifies the caller's JWT and role (`master_admin`, `franchise_admin`, or `cafe_admin`) before creating or suspending user accounts.

---

## 5. Verification Checklist

Run `22_database_verification.sql` and confirm:
- Query 1 returns **24 tables**, all with `rls_enabled = true`.
- Query 2 returns **0 rows** (zero permissive `USING (true)` or `public`-role policies).
- Query 5 returns `basic (3)`, `standard (6)`, `premium (9)`, `enterprise (10)`.
