-- ============================================================================
-- 02_profiles_and_user_roles.sql
-- ============================================================================
-- Purpose:
--   Creates user profiles linked 1:1 with Supabase Auth (auth.users) and
--   platform-level user_roles (specifically master_admin). Organization-level
--   roles live in franchise_members and cafe_members.
--
-- Dependencies:
--   01_extensions_and_enums.sql, auth.users (managed by Supabase Auth).
--
-- Execution Order:
--   Step 2 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly (CREATE TABLE IF NOT EXISTS).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  suspended_reason TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_email_nonempty CHECK (LENGTH(TRIM(email)) > 3)
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_roles_user_role_key UNIQUE (user_id, role)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('profiles', 'user_roles');
-- Expected: 2 rows (profiles, user_roles).
