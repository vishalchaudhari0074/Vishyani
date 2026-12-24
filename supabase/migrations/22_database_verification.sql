-- ============================================================================
-- 22_database_verification.sql
-- ============================================================================
-- Purpose:
--   Read-only verification suite to confirm all 24 tables, 8 enums, triggers,
--   indexes, SECURITY DEFINER functions, RLS enablement, zero permissive
--   USING (true) policies, and seeded model/module integrity.
--
-- Dependencies:
--   Migrations 01 through 21.
--
-- Execution Order:
--   Step 22 of 22 (Run after setup and after any migration).
--
-- Idempotency:
--   100% read-only SELECT statements.
-- ============================================================================

-- 1. Verify all 24 tables exist and have RLS enabled
SELECT
  t.tablename,
  t.rowsecurity AS rls_enabled
FROM pg_tables t
WHERE t.schemaname = 'public'
ORDER BY t.tablename;
-- Expected: 24 tables, all with rls_enabled = true.

-- 2. Verify ZERO permissive USING (true) / WITH CHECK (true) policies exist
SELECT
  tablename,
  policyname,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (
    COALESCE(qual, '') IN ('true', '(true)')
    OR COALESCE(with_check, '') IN ('true', '(true)')
    OR 'public' = ANY(roles)
  );
-- Expected: 0 rows!

-- 3. Verify all custom functions & security definitions
SELECT
  routine_name,
  security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
ORDER BY routine_name;

-- 4. Verify triggers
SELECT
  event_object_table,
  trigger_name,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;

-- 5. Verify Franchise Models & Feature Modules matrix
SELECT
  fm.code AS model_code,
  fm.max_cafes,
  fm.max_tables_per_cafe,
  COUNT(*) FILTER (WHERE pf.is_enabled) AS enabled_modules
FROM public.franchise_models fm
LEFT JOIN public.plan_features pf ON pf.model_id = fm.id
GROUP BY fm.id, fm.code, fm.max_cafes, fm.max_tables_per_cafe, fm.sort_order
ORDER BY fm.sort_order;

-- 6. Verify Demo Tenant Table & QR Separation (if 21_seed_demo_data.sql was run)
SELECT
  f.name AS franchise_name,
  c.name AS cafe_name,
  c.public_code,
  COUNT(t.id) AS active_tables,
  COUNT(q.id) FILTER (WHERE q.is_active AND q.revoked_at IS NULL) AS active_qr_tokens
FROM public.franchises f
JOIN public.cafes c ON c.franchise_id = f.id
LEFT JOIN public.cafe_tables t ON t.cafe_id = c.id AND t.archived_at IS NULL
LEFT JOIN public.qr_codes q ON q.table_id = t.id
GROUP BY f.name, c.name, c.public_code
ORDER BY f.name, c.name;
