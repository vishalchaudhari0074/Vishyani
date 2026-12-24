-- ============================================================================
-- 01_extensions_and_enums.sql
-- ============================================================================
-- Purpose:
--   Installs required PostgreSQL extensions (pgcrypto) and creates strongly
--   typed enum types used across the multi-franchise, multi-cafe SaaS schema.
--
-- Dependencies:
--   None. Must execute first.
--
-- Execution Order:
--   Step 1 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly. Uses IF NOT EXISTS and duplicate_object guards.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM (
    'master_admin',
    'franchise_admin',
    'cafe_admin',
    'staff'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.entity_status AS ENUM (
    'ACTIVE',
    'INACTIVE',
    'SUSPENDED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.table_status AS ENUM (
    'Available',
    'Occupied',
    'Inactive'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.order_status AS ENUM (
    'New',
    'Accepted',
    'Preparing',
    'Ready',
    'Completed',
    'Cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.reward_activity_type AS ENUM (
    'GOOGLE_REVIEW',
    'INSTAGRAM_FOLLOW',
    'INSTAGRAM_STORY',
    'VISIT_VERIFICATION'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.reward_request_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.customer_reward_status AS ENUM (
    'ACTIVE',
    'UNLOCKED',
    'REDEEMED',
    'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.reward_action_type AS ENUM (
    'STAMP_AWARDED',
    'REWARD_UNLOCKED',
    'REWARD_REDEEMED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Verification Query (Read-Only):
-- SELECT typname FROM pg_type WHERE typnamespace = 'public'::regnamespace AND typtype = 'e' ORDER BY typname;
-- Expected: 8 enum types (app_role, customer_reward_status, entity_status, order_status,
--           reward_action_type, reward_activity_type, reward_request_status, table_status).
