# SQL Execution Order (`supabase/migrations/`)

Run all SQL files in `c:\Users\visha\Desktop\Project\Project 1\Cafora\supabase\migrations\` strictly in numerical order `01` -> `22`:

| Step | File | Purpose |
|---|---|---|
| 1 | `01_extensions_and_enums.sql` | Enables `pgcrypto` and creates 8 PostgreSQL enum types |
| 2 | `02_profiles_and_user_roles.sql` | Creates `profiles` and platform-level `user_roles` |
| 3 | `03_franchise_models_and_features.sql` | Creates `franchise_models`, `feature_modules`, and `plan_features` |
| 4 | `04_franchises.sql` | Creates `franchises` and `franchise_members` |
| 5 | `05_cafes_and_cafe_members.sql` | Creates `cafes` (with composite `(franchise_id, id)` FK target) and `cafe_members` |
| 6 | `06_cafe_settings.sql` | Creates 1:1 `cafe_settings` table |
| 7 | `07_cafe_tables_and_qr_codes.sql` | Creates dynamic `cafe_tables` and revocable `qr_codes` |
| 8 | `08_categories_and_menu_items.sql` | Creates cafe-scoped `categories` and `menu_items` |
| 9 | `09_orders_and_order_items.sql` | Creates cafe-scoped `orders` and `order_items` |
| 10 | `10_rewards_and_reward_activities.sql` | Creates `rewards` and configurable `reward_activities` |
| 11 | `11_customer_rewards_and_verification.sql` | Creates `customer_rewards` and `reward_verification_requests` |
| 12 | `12_reward_history_and_redemptions.sql` | Creates `reward_stamp_history` and `reward_redemptions` |
| 13 | `13_notifications_and_activity_logs.sql` | Creates `notifications` and `activity_logs` |
| 14 | `14_indexes_and_constraints.sql` | Adds composite performance indexes and unique invariants |
| 15 | `15_database_functions.sql` | Installs auth helpers and `SECURITY DEFINER` RPCs |
| 16 | `16_database_triggers.sql` | Installs `updated_at`, default settings, quota caps, and occupancy triggers |
| 17 | `17_enable_rls.sql` | Enables RLS on all 24 tables and configures `supabase_realtime` |
| 18 | `18_rls_policies.sql` | Applies strict role & tenant isolation RLS policies |
| 19 | `19_storage_policies.sql` | Creates `cafe-assets` bucket and tenant-scoped storage policies |
| 20 | `20_seed_master_admin_setup.sql` | Seeds 10 `feature_modules`, 4 `franchise_models`, `plan_features`, and Master Admin promote helper |
| 21 | `21_seed_demo_data.sql` | *(Optional)* Seeds demo franchises, cafes, dynamic tables, QR tokens, and menu items |
| 22 | `22_database_verification.sql` | Read-only audit queries confirming RLS, zero `USING (true)` policies, and seed counts |
| 23 | `23_grant_authenticated_privileges.sql` | Grants explicit `public` table/sequence privileges to `authenticated` and `service_role` while keeping `anon` revoked |
| 24 | `24_franchise_themes_and_qr_copy.sql` | Updates QR footer copy default to `Scan to Order`, adds `update_franchise_branding` RPC, and inherits franchise themes into cafes |
| 25 | `25_welcome_screen_config.sql` | Adds `platform_welcome_settings`, `welcome_screen` feature module, welcome customization columns on `cafe_settings`, `restore_cafe_welcome_defaults` RPC, and hierarchy resolution in `resolve_qr_menu_context` |

**Note on Dependency Order:** `03_franchise_models_and_features.sql` executes before `04_franchises.sql` because `franchises.model_id` references `franchise_models(id)`.  
**Verification Script (Separate):** `supabase/tests/rls_and_integrity_tests.sql` is a non-destructive `BEGIN ... ROLLBACK` test script executed manually after `21_seed_demo_data.sql`.
