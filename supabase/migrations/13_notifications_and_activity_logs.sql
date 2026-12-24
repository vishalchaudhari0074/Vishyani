-- ============================================================================
-- 13_notifications_and_activity_logs.sql
-- ============================================================================
-- Purpose:
--   Creates persistent multi-tenant operational notifications (Master,
--   Franchise, and Cafe levels) and an immutable administrative activity log.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 02_profiles_and_user_roles.sql,
--   04_franchises.sql, 05_cafes_and_cafe_members.sql.
--
-- Execution Order:
--   Step 13 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID REFERENCES public.franchises(id) ON DELETE CASCADE,
  cafe_id UUID REFERENCES public.cafes(id) ON DELETE CASCADE,
  target_role public.app_role NOT NULL DEFAULT 'cafe_admin',
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notifications_type_nonempty CHECK (LENGTH(TRIM(type)) > 0)
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT,
  actor_role public.app_role,
  franchise_id UUID REFERENCES public.franchises(id) ON DELETE SET NULL,
  cafe_id UUID REFERENCES public.cafes(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT activity_logs_action_nonempty CHECK (LENGTH(TRIM(action)) > 0)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('notifications', 'activity_logs');
-- Expected: 2 rows.
