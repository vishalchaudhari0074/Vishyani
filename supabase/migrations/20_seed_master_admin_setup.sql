-- ============================================================================
-- 20_seed_master_admin_setup.sql
-- ============================================================================
-- Purpose:
--   Seeds the platform feature_modules catalog and the 4 default Franchise
--   Models (Basic, Standard, Premium, Enterprise) with their plan_features.
--   Also provides a safe helper block to promote an existing Supabase Auth
--   user (created in Supabase Dashboard -> Authentication) to master_admin.
--
-- Security Note:
--   Does NOT create hardcoded passwords or dummy credentials.
--
-- Dependencies:
--   Migrations 01 through 19.
--
-- Execution Order:
--   Step 20 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly (ON CONFLICT DO UPDATE / DO NOTHING).
-- ============================================================================

-- 1. Seed Feature Modules Catalog
INSERT INTO public.feature_modules (module_key, name, description, category, is_globally_enabled, sort_order) VALUES
  ('qr_ordering', 'QR Table Ordering', 'Customer QR menu, cart, checkout & WhatsApp dispatch', 'core', TRUE, 1),
  ('menu_management', 'Menu & Category CRUD', 'Create, update, archive categories & food items', 'core', TRUE, 2),
  ('order_management', 'Live Order Management', 'Live kitchen order queue, status flow & audio alerts', 'core', TRUE, 3),
  ('rewards', 'Digital Loyalty Rewards', 'Multi-cycle stamp card, social/visit claims & redemptions', 'engagement', TRUE, 4),
  ('sales_reports', 'Sales Reports & Exports', 'Date-filtered sales analytics, Excel (.xlsx) & PDF export', 'analytics', TRUE, 5),
  ('advanced_qr_customization', 'Advanced QR Customization', 'Custom QR card headlines, brand colors & logo print sheets', 'branding', TRUE, 6),
  ('advanced_analytics', 'Advanced Analytics', 'Item-level popularity & cross-period performance insights', 'analytics', TRUE, 7),
  ('multi_cafe_reporting', 'Multi-Cafe Reporting', 'Consolidated franchise-wide cafe comparison reporting', 'franchise', TRUE, 8),
  ('staff_management', 'Staff & Permissions', 'Role-scoped cafe staff accounts with module permissions', 'operations', TRUE, 9),
  ('custom_integrations', 'Custom Integrations', 'Custom branding & future external webhook integrations', 'enterprise', TRUE, 10),
  ('welcome_screen', 'Animated QR Welcome Screen', 'Custom branded animated welcome experience after QR scan', 'branding', TRUE, 11)
ON CONFLICT (module_key) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    sort_order = EXCLUDED.sort_order;

-- 2. Seed Default Franchise Models
INSERT INTO public.franchise_models (id, code, name, description, max_cafes, max_tables_per_cafe, is_active, is_system, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'basic', 'Basic Model', 'Essential QR ordering, menu management & live order handling for single/small cafes.', 1, 10, TRUE, TRUE, 1),
  ('a0000000-0000-0000-0000-000000000002', 'standard', 'Standard Model', 'Adds Loyalty Rewards, Sales Reports (Excel/PDF) & Advanced QR Customization.', 3, 20, TRUE, TRUE, 2),
  ('a0000000-0000-0000-0000-000000000003', 'premium', 'Premium Model', 'Adds Multi-Cafe Reporting, Advanced Analytics & Staff Management.', 10, 40, TRUE, TRUE, 3),
  ('a0000000-0000-0000-0000-000000000004', 'enterprise', 'Enterprise Model', 'Full platform capabilities, high cafe/table quotas & Custom Integrations.', 100, 150, TRUE, TRUE, 4)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    max_cafes = EXCLUDED.max_cafes,
    max_tables_per_cafe = EXCLUDED.max_tables_per_cafe,
    sort_order = EXCLUDED.sort_order;

-- 3. Seed Plan Features Matrix
WITH matrix(model_code, module_key, is_enabled) AS (
  VALUES
    -- Basic
    ('basic', 'qr_ordering', TRUE),
    ('basic', 'menu_management', TRUE),
    ('basic', 'order_management', TRUE),
    ('basic', 'rewards', FALSE),
    ('basic', 'sales_reports', FALSE),
    ('basic', 'advanced_qr_customization', FALSE),
    ('basic', 'advanced_analytics', FALSE),
    ('basic', 'multi_cafe_reporting', FALSE),
    ('basic', 'staff_management', FALSE),
    ('basic', 'custom_integrations', FALSE),
    ('basic', 'welcome_screen', TRUE),
    -- Standard
    ('standard', 'qr_ordering', TRUE),
    ('standard', 'menu_management', TRUE),
    ('standard', 'order_management', TRUE),
    ('standard', 'rewards', TRUE),
    ('standard', 'sales_reports', TRUE),
    ('standard', 'advanced_qr_customization', TRUE),
    ('standard', 'advanced_analytics', FALSE),
    ('standard', 'multi_cafe_reporting', FALSE),
    ('standard', 'staff_management', FALSE),
    ('standard', 'custom_integrations', FALSE),
    ('standard', 'welcome_screen', TRUE),
    -- Premium
    ('premium', 'qr_ordering', TRUE),
    ('premium', 'menu_management', TRUE),
    ('premium', 'order_management', TRUE),
    ('premium', 'rewards', TRUE),
    ('premium', 'sales_reports', TRUE),
    ('premium', 'advanced_qr_customization', TRUE),
    ('premium', 'advanced_analytics', TRUE),
    ('premium', 'multi_cafe_reporting', TRUE),
    ('premium', 'staff_management', TRUE),
    ('premium', 'custom_integrations', FALSE),
    ('premium', 'welcome_screen', TRUE),
    -- Enterprise
    ('enterprise', 'qr_ordering', TRUE),
    ('enterprise', 'menu_management', TRUE),
    ('enterprise', 'order_management', TRUE),
    ('enterprise', 'rewards', TRUE),
    ('enterprise', 'sales_reports', TRUE),
    ('enterprise', 'advanced_qr_customization', TRUE),
    ('enterprise', 'advanced_analytics', TRUE),
    ('enterprise', 'multi_cafe_reporting', TRUE),
    ('enterprise', 'staff_management', TRUE),
    ('enterprise', 'custom_integrations', TRUE),
    ('enterprise', 'welcome_screen', TRUE)
)
INSERT INTO public.plan_features (model_id, module_key, is_enabled)
SELECT fm.id, matrix.module_key, matrix.is_enabled
FROM matrix
JOIN public.franchise_models fm ON fm.code = matrix.model_code
ON CONFLICT (model_id, module_key) DO UPDATE
SET is_enabled = EXCLUDED.is_enabled;

-- 4. Bootstrap Master Admin Profile Sync Helper
-- After creating your Master Admin user inside Supabase Dashboard -> Authentication -> Users,
-- replace 'master-admin@yourdomain.com' below and run those statements once:
--
-- INSERT INTO public.profiles (id, email, full_name, is_active)
-- SELECT id, email, COALESCE(raw_user_meta_data ->> 'full_name', 'Platform Master Admin'), TRUE
-- FROM auth.users WHERE LOWER(email) = LOWER('master-admin@yourdomain.com')
-- ON CONFLICT (id) DO UPDATE SET is_active = TRUE;
--
-- INSERT INTO public.user_roles (user_id, role, is_active)
-- SELECT id, 'master_admin'::public.app_role, TRUE
-- FROM auth.users WHERE LOWER(email) = LOWER('master-admin@yourdomain.com')
-- ON CONFLICT (user_id, role) DO UPDATE SET is_active = TRUE;

-- Verification Query (Read-Only):
-- SELECT fm.code, COUNT(*) FILTER (WHERE pf.is_enabled) AS enabled_modules
-- FROM public.franchise_models fm
-- JOIN public.plan_features pf ON pf.model_id = fm.id
-- GROUP BY fm.code, fm.sort_order ORDER BY fm.sort_order;
-- Expected: basic=3, standard=6, premium=9, enterprise=10.
