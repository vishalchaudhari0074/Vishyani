-- ============================================================================
-- 10_rewards_and_reward_activities.sql
-- ============================================================================
-- Purpose:
--   Creates cafe-scoped loyalty reward campaigns and per-visit activity rules
--   so each cafe can configure its own reward threshold, expiry, and tasks.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 05_cafes_and_cafe_members.sql.
--
-- Execution Order:
--   Step 10 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  name TEXT NOT NULL DEFAULT 'Free Thick Cold Coffee',
  description TEXT DEFAULT 'Get one free Thick Cold Coffee after completing 5 verified visits.',
  required_visits INT NOT NULL DEFAULT 5,
  expiry_date TIMESTAMPTZ DEFAULT '2027-12-31 23:59:59+05:30',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT rewards_cafe_fk FOREIGN KEY (franchise_id, cafe_id)
    REFERENCES public.cafes(franchise_id, id) ON DELETE CASCADE,
  CONSTRAINT rewards_tenant_id_key UNIQUE (franchise_id, cafe_id, id),
  CONSTRAINT rewards_name_nonempty CHECK (LENGTH(TRIM(name)) >= 2),
  CONSTRAINT rewards_required_visits_range CHECK (required_visits BETWEEN 1 AND 30)
);

CREATE TABLE IF NOT EXISTS public.reward_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  reward_id UUID NOT NULL,
  visit_number INT NOT NULL,
  activity_type public.reward_activity_type NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  external_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reward_activities_reward_fk FOREIGN KEY (franchise_id, cafe_id, reward_id)
    REFERENCES public.rewards(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT reward_activities_reward_visit_key UNIQUE (reward_id, visit_number),
  CONSTRAINT reward_activities_visit_positive CHECK (visit_number >= 1)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('rewards', 'reward_activities');
-- Expected: 2 rows.
