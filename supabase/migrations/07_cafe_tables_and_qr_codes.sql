-- ============================================================================
-- 07_cafe_tables_and_qr_codes.sql
-- ============================================================================
-- Purpose:
--   Replaces the hardcoded 10-table model with dynamic per-cafe tables and
--   revocable, high-entropy cryptographic QR tokens.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 02_profiles_and_user_roles.sql,
--   05_cafes_and_cafe_members.sql.
--
-- Execution Order:
--   Step 7 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cafe_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  table_number INT NOT NULL,
  table_name TEXT NOT NULL DEFAULT '',
  capacity INT NOT NULL DEFAULT 4,
  status public.table_status NOT NULL DEFAULT 'Available',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cafe_tables_cafe_fk FOREIGN KEY (franchise_id, cafe_id)
    REFERENCES public.cafes(franchise_id, id) ON DELETE RESTRICT,
  CONSTRAINT cafe_tables_franchise_cafe_id_key UNIQUE (franchise_id, cafe_id, id),
  CONSTRAINT cafe_tables_number_positive CHECK (table_number >= 1),
  CONSTRAINT cafe_tables_capacity_positive CHECK (capacity >= 1 AND capacity <= 100)
);

CREATE TABLE IF NOT EXISTS public.qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  table_id UUID NOT NULL,
  qr_token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  version INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT qr_codes_table_fk FOREIGN KEY (franchise_id, cafe_id, table_id)
    REFERENCES public.cafe_tables(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT qr_codes_token_length CHECK (LENGTH(qr_token) >= 24),
  CONSTRAINT qr_codes_version_positive CHECK (version >= 1)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('cafe_tables', 'qr_codes');
-- Expected: 2 rows.
