-- ============================================================================
-- 23_grant_authenticated_privileges.sql
-- ============================================================================
-- Purpose:
--   Fixes PostgreSQL SQL-level table & sequence GRANT privileges for Supabase's
--   `authenticated` and `service_role` roles across all 24 tables in `public`,
--   while keeping `anon` revoked from direct table access (customer flows use
--   SECURITY DEFINER RPCs only).
--
--   Run this once in the Supabase SQL Editor if your project returns:
--     "permission denied for table activity_logs" (or any public table)
--   when logged in as an authenticated admin.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Keep anon locked out of direct table reads/writes (RPCs handle QR menu/orders/rewards)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- Allow authenticated PostgREST role to reach table RLS policies defined in 18_rls_policies.sql
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Ensure Edge Functions (service_role) have full access
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Future-proof default privileges for tables/sequences created in schema public
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated, service_role;

-- Verification Query (Read-Only):
-- SELECT table_name, privilege_type
-- FROM information_schema.role_table_grants
-- WHERE grantee = 'authenticated' AND table_schema = 'public'
-- ORDER BY table_name, privilege_type;
