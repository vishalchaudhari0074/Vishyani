-- ============================================================================
-- 18_rls_policies.sql
-- ============================================================================
-- Purpose:
--   Implements strict multi-tenant, role-based, and feature-module-aware
--   PostgreSQL Row Level Security policies across all 24 tables.
--   Zero unrestricted USING (true) / WITH CHECK (true) policies exist.
--   Anonymous customer flows operate exclusively via SECURITY DEFINER RPCs.
--
-- Dependencies:
--   Migrations 01 through 17.
--
-- Execution Order:
--   Step 18 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly (DROP POLICY IF EXISTS before CREATE POLICY).
-- ============================================================================

-- Helper macro note: every policy restricts to `authenticated` (except none for anon,
-- since anon accesses public QR menu/orders/rewards strictly through hardened RPCs).

-- ----------------------------------------------------------------------------
-- 1. PROFILES & USER ROLES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_master_admin()
    OR EXISTS (
      SELECT 1 FROM public.cafe_members cm
      WHERE cm.user_id = profiles.id
        AND (public.is_franchise_admin(cm.franchise_id) OR public.is_cafe_admin(cm.cafe_id))
    )
  );

DROP POLICY IF EXISTS profiles_update_self_or_master ON public.profiles;
CREATE POLICY profiles_update_self_or_master ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_master_admin())
  WITH CHECK (
    public.is_master_admin()
    OR (id = auth.uid() AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()))
  );

DROP POLICY IF EXISTS user_roles_select ON public.user_roles;
CREATE POLICY user_roles_select ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_master_admin());

DROP POLICY IF EXISTS user_roles_master_all ON public.user_roles;
CREATE POLICY user_roles_master_all ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

-- ----------------------------------------------------------------------------
-- 2. FRANCHISE MODELS, FEATURE MODULES & PLAN FEATURES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS franchise_models_select ON public.franchise_models;
CREATE POLICY franchise_models_select ON public.franchise_models
  FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS franchise_models_master_write ON public.franchise_models;
CREATE POLICY franchise_models_master_write ON public.franchise_models
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS feature_modules_select ON public.feature_modules;
CREATE POLICY feature_modules_select ON public.feature_modules
  FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS feature_modules_master_write ON public.feature_modules;
CREATE POLICY feature_modules_master_write ON public.feature_modules
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS plan_features_select ON public.plan_features;
CREATE POLICY plan_features_select ON public.plan_features
  FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS plan_features_master_write ON public.plan_features;
CREATE POLICY plan_features_master_write ON public.plan_features
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS platform_welcome_select ON public.platform_welcome_settings;
CREATE POLICY platform_welcome_select ON public.platform_welcome_settings
  FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS platform_welcome_master_write ON public.platform_welcome_settings;
CREATE POLICY platform_welcome_master_write ON public.platform_welcome_settings
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

-- ----------------------------------------------------------------------------
-- 3. FRANCHISES & FRANCHISE MEMBERS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS franchises_select ON public.franchises;
CREATE POLICY franchises_select ON public.franchises
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(id)
    OR EXISTS (
      SELECT 1 FROM public.cafe_members cm
      WHERE cm.franchise_id = franchises.id AND cm.user_id = auth.uid() AND cm.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS franchises_master_write ON public.franchises;
CREATE POLICY franchises_master_write ON public.franchises
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS franchise_members_select ON public.franchise_members;
CREATE POLICY franchise_members_select ON public.franchise_members
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR user_id = auth.uid()
    OR public.is_franchise_admin(franchise_id)
  );

DROP POLICY IF EXISTS franchise_members_master_write ON public.franchise_members;
CREATE POLICY franchise_members_master_write ON public.franchise_members
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

-- ----------------------------------------------------------------------------
-- 4. CAFES, CAFE MEMBERS & CAFE SETTINGS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS cafes_select ON public.cafes;
CREATE POLICY cafes_select ON public.cafes
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(id)
  );

DROP POLICY IF EXISTS cafes_insert ON public.cafes;
CREATE POLICY cafes_insert ON public.cafes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
  );

DROP POLICY IF EXISTS cafes_update ON public.cafes;
CREATE POLICY cafes_update ON public.cafes
  FOR UPDATE TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(id, 'settings')
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (
      public.has_cafe_permission(id, 'settings')
      AND franchise_id = (SELECT c.franchise_id FROM public.cafes c WHERE c.id = cafes.id)
      AND status = (SELECT c.status FROM public.cafes c WHERE c.id = cafes.id)
      AND feature_config = (SELECT c.feature_config FROM public.cafes c WHERE c.id = cafes.id)
    )
  );

DROP POLICY IF EXISTS cafes_delete ON public.cafes;
CREATE POLICY cafes_delete ON public.cafes
  FOR DELETE TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
  );

DROP POLICY IF EXISTS cafe_members_select ON public.cafe_members;
CREATE POLICY cafe_members_select ON public.cafe_members
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR user_id = auth.uid()
    OR public.has_cafe_permission(cafe_id, 'staff')
  );

DROP POLICY IF EXISTS cafe_members_write ON public.cafe_members;
CREATE POLICY cafe_members_write ON public.cafe_members
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (public.is_cafe_admin(cafe_id) AND role = 'staff')
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (public.is_cafe_admin(cafe_id) AND role = 'staff')
  );

DROP POLICY IF EXISTS cafe_settings_select ON public.cafe_settings;
CREATE POLICY cafe_settings_select ON public.cafe_settings
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(cafe_id)
  );

DROP POLICY IF EXISTS cafe_settings_write ON public.cafe_settings;
CREATE POLICY cafe_settings_write ON public.cafe_settings
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'settings')
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'settings')
  );

-- ----------------------------------------------------------------------------
-- 5. CAFE TABLES & QR CODES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS cafe_tables_select ON public.cafe_tables;
CREATE POLICY cafe_tables_select ON public.cafe_tables
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(cafe_id)
  );

DROP POLICY IF EXISTS cafe_tables_write ON public.cafe_tables;
CREATE POLICY cafe_tables_write ON public.cafe_tables
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'tables')
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'tables')
  );

DROP POLICY IF EXISTS qr_codes_select ON public.qr_codes;
CREATE POLICY qr_codes_select ON public.qr_codes
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'qr')
    OR public.has_cafe_permission(cafe_id, 'tables')
  );

DROP POLICY IF EXISTS qr_codes_write ON public.qr_codes;
CREATE POLICY qr_codes_write ON public.qr_codes
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'qr')
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'qr')
  );

-- ----------------------------------------------------------------------------
-- 6. CATEGORIES & MENU ITEMS (GATED BY menu_management MODULE)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS categories_select ON public.categories;
CREATE POLICY categories_select ON public.categories
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(cafe_id)
  );

DROP POLICY IF EXISTS categories_write ON public.categories;
CREATE POLICY categories_write ON public.categories
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'menu') AND public.has_cafe_feature(cafe_id, 'menu_management'))
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'menu') AND public.has_cafe_feature(cafe_id, 'menu_management'))
  );

DROP POLICY IF EXISTS menu_items_select ON public.menu_items;
CREATE POLICY menu_items_select ON public.menu_items
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(cafe_id)
  );

DROP POLICY IF EXISTS menu_items_write ON public.menu_items;
CREATE POLICY menu_items_write ON public.menu_items
  FOR ALL TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'menu') AND public.has_cafe_feature(cafe_id, 'menu_management'))
  )
  WITH CHECK (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'menu') AND public.has_cafe_feature(cafe_id, 'menu_management'))
  );

-- ----------------------------------------------------------------------------
-- 7. ORDERS & ORDER ITEMS (PROTECTED CUSTOMER PII + CAFE ISOLATION)
-- ----------------------------------------------------------------------------
-- Note: Master Admin accesses aggregated non-PII totals via get_master_dashboard_analytics() RPC,
-- NOT raw customer_phone rows.
DROP POLICY IF EXISTS orders_select ON public.orders;
CREATE POLICY orders_select ON public.orders
  FOR SELECT TO authenticated
  USING (
    public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'orders')
    OR (public.has_cafe_permission(cafe_id, 'reports') AND public.has_cafe_feature(cafe_id, 'sales_reports'))
  );

DROP POLICY IF EXISTS orders_update ON public.orders;
CREATE POLICY orders_update ON public.orders
  FOR UPDATE TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'orders')
    AND public.has_cafe_feature(cafe_id, 'order_management')
  )
  WITH CHECK (
    public.has_cafe_permission(cafe_id, 'orders')
    AND public.has_cafe_feature(cafe_id, 'order_management')
  );

DROP POLICY IF EXISTS orders_delete ON public.orders;
CREATE POLICY orders_delete ON public.orders
  FOR DELETE TO authenticated
  USING (public.is_cafe_admin(cafe_id));

DROP POLICY IF EXISTS order_items_select ON public.order_items;
CREATE POLICY order_items_select ON public.order_items
  FOR SELECT TO authenticated
  USING (
    public.is_franchise_admin(franchise_id)
    OR public.has_cafe_permission(cafe_id, 'orders')
    OR (public.has_cafe_permission(cafe_id, 'reports') AND public.has_cafe_feature(cafe_id, 'sales_reports'))
  );

-- ----------------------------------------------------------------------------
-- 8. REWARDS SYSTEM (GATED BY rewards MODULE & CAFE PERMISSIONS)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS rewards_select ON public.rewards;
CREATE POLICY rewards_select ON public.rewards
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(cafe_id)
  );

DROP POLICY IF EXISTS rewards_write ON public.rewards;
CREATE POLICY rewards_write ON public.rewards
  FOR ALL TO authenticated
  USING (
    public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'rewards') AND public.has_cafe_feature(cafe_id, 'rewards'))
  )
  WITH CHECK (
    public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'rewards') AND public.has_cafe_feature(cafe_id, 'rewards'))
  );

DROP POLICY IF EXISTS reward_activities_select ON public.reward_activities;
CREATE POLICY reward_activities_select ON public.reward_activities
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR public.is_franchise_admin(franchise_id)
    OR public.is_cafe_member(cafe_id)
  );

DROP POLICY IF EXISTS reward_activities_write ON public.reward_activities;
CREATE POLICY reward_activities_write ON public.reward_activities
  FOR ALL TO authenticated
  USING (
    public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'rewards') AND public.has_cafe_feature(cafe_id, 'rewards'))
  )
  WITH CHECK (
    public.is_franchise_admin(franchise_id)
    OR (public.has_cafe_permission(cafe_id, 'rewards') AND public.has_cafe_feature(cafe_id, 'rewards'))
  );

DROP POLICY IF EXISTS customer_rewards_select ON public.customer_rewards;
CREATE POLICY customer_rewards_select ON public.customer_rewards
  FOR SELECT TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  );

DROP POLICY IF EXISTS customer_rewards_write ON public.customer_rewards;
CREATE POLICY customer_rewards_write ON public.customer_rewards
  FOR ALL TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  )
  WITH CHECK (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  );

DROP POLICY IF EXISTS reward_verif_select ON public.reward_verification_requests;
CREATE POLICY reward_verif_select ON public.reward_verification_requests
  FOR SELECT TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  );

DROP POLICY IF EXISTS reward_verif_write ON public.reward_verification_requests;
CREATE POLICY reward_verif_write ON public.reward_verification_requests
  FOR ALL TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  )
  WITH CHECK (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  );

DROP POLICY IF EXISTS reward_history_select ON public.reward_stamp_history;
CREATE POLICY reward_history_select ON public.reward_stamp_history
  FOR SELECT TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  );

DROP POLICY IF EXISTS reward_history_write ON public.reward_stamp_history;
CREATE POLICY reward_history_write ON public.reward_stamp_history
  FOR DELETE TO authenticated
  USING (public.is_cafe_admin(cafe_id) AND public.has_cafe_feature(cafe_id, 'rewards'));

DROP POLICY IF EXISTS reward_redemptions_select ON public.reward_redemptions;
CREATE POLICY reward_redemptions_select ON public.reward_redemptions
  FOR SELECT TO authenticated
  USING (
    public.has_cafe_permission(cafe_id, 'rewards')
    AND public.has_cafe_feature(cafe_id, 'rewards')
  );

-- ----------------------------------------------------------------------------
-- 9. NOTIFICATIONS & ACTIVITY LOGS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (franchise_id IS NOT NULL AND public.is_franchise_admin(franchise_id))
    OR (cafe_id IS NOT NULL AND public.is_cafe_member(cafe_id))
  );

DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    public.is_master_admin()
    OR (franchise_id IS NOT NULL AND public.is_franchise_admin(franchise_id))
    OR (cafe_id IS NOT NULL AND public.is_cafe_member(cafe_id))
  )
  WITH CHECK (
    public.is_master_admin()
    OR (franchise_id IS NOT NULL AND public.is_franchise_admin(franchise_id))
    OR (cafe_id IS NOT NULL AND public.is_cafe_member(cafe_id))
  );

DROP POLICY IF EXISTS activity_logs_select ON public.activity_logs;
CREATE POLICY activity_logs_select ON public.activity_logs
  FOR SELECT TO authenticated
  USING (
    public.is_master_admin()
    OR (franchise_id IS NOT NULL AND public.is_franchise_admin(franchise_id))
    OR (cafe_id IS NOT NULL AND public.is_cafe_admin(cafe_id))
  );

-- Verification Query (Read-Only):
-- SELECT schemaname, tablename, policyname, roles, cmd
-- FROM pg_policies
-- WHERE schemaname = 'public'
-- ORDER BY tablename, policyname;
-- Expected: Zero policies referencing 'public' role or USING (true).
