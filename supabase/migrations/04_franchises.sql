-- ============================================================================
-- 04_franchises.sql
-- ============================================================================
-- Purpose:
--   Creates the franchises table (Level 2 tenant boundary) and franchise_members
--   table mapping Franchise Admin users to their assigned franchise.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 02_profiles_and_user_roles.sql,
--   03_franchise_models_and_features.sql.
--
-- Execution Order:
--   Step 4 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.franchises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  franchise_code TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  address TEXT,
  model_id UUID NOT NULL REFERENCES public.franchise_models(id) ON DELETE RESTRICT,
  status public.entity_status NOT NULL DEFAULT 'ACTIVE',
  feature_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  branding_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  archived_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT franchises_name_nonempty CHECK (LENGTH(TRIM(name)) >= 2),
  CONSTRAINT franchises_code_format CHECK (franchise_code ~ '^[A-Za-z0-9_-]{2,40}$')
);

CREATE TABLE IF NOT EXISTS public.franchise_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL REFERENCES public.franchises(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'franchise_admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT franchise_members_role_check CHECK (role = 'franchise_admin'),
  CONSTRAINT franchise_members_franchise_user_key UNIQUE (franchise_id, user_id)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('franchises', 'franchise_members');
-- Expected: 2 rows.
