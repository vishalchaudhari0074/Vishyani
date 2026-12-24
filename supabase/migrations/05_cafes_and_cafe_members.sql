-- ============================================================================
-- 05_cafes_and_cafe_members.sql
-- ============================================================================
-- Purpose:
--   Creates cafes (Level 3 tenant boundary owned by a franchise) and
--   cafe_members mapping Cafe Admins and permissioned Staff to a single cafe.
--   Defines UNIQUE (franchise_id, id) on cafes so all child tables can enforce
--   cross-table tenant consistency at the PostgreSQL FK level.
--
-- Dependencies:
--   02_profiles_and_user_roles.sql, 04_franchises.sql.
--
-- Execution Order:
--   Step 5 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cafes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL REFERENCES public.franchises(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  cafe_code TEXT NOT NULL UNIQUE,
  public_code TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  address TEXT,
  contact_number TEXT,
  whatsapp_number TEXT,
  opening_hours TEXT DEFAULT '09:00 AM - 11:00 PM',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  status public.entity_status NOT NULL DEFAULT 'ACTIVE',
  feature_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  archived_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cafes_franchise_id_id_key UNIQUE (franchise_id, id),
  CONSTRAINT cafes_name_nonempty CHECK (LENGTH(TRIM(name)) >= 2),
  CONSTRAINT cafes_code_format CHECK (cafe_code ~ '^[A-Za-z0-9_-]{2,40}$'),
  CONSTRAINT cafes_public_code_format CHECK (public_code ~ '^[a-z0-9-]{2,60}$')
);

CREATE TABLE IF NOT EXISTS public.cafe_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'cafe_admin',
  permissions JSONB NOT NULL DEFAULT '{
    "orders": true,
    "menu": true,
    "tables": true,
    "qr": true,
    "rewards": true,
    "reports": true,
    "settings": false,
    "staff": false
  }'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cafe_members_role_check CHECK (role IN ('cafe_admin', 'staff')),
  CONSTRAINT cafe_members_cafe_fk FOREIGN KEY (franchise_id, cafe_id)
    REFERENCES public.cafes(franchise_id, id) ON DELETE CASCADE,
  CONSTRAINT cafe_members_cafe_user_key UNIQUE (cafe_id, user_id)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('cafes', 'cafe_members');
-- Expected: 2 rows.
