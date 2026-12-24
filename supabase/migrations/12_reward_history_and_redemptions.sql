-- ============================================================================
-- 12_reward_history_and_redemptions.sql
-- ============================================================================
-- Purpose:
--   Creates cafe-scoped reward_stamp_history and reward_redemptions tables
--   preserving full audit history of stamp awards, unlocks, and redemptions.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 02_profiles_and_user_roles.sql,
--   10_rewards_and_reward_activities.sql, 11_customer_rewards_and_verification.sql.
--
-- Execution Order:
--   Step 12 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.reward_stamp_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  reward_id UUID NOT NULL,
  request_id UUID,
  customer_phone TEXT NOT NULL,
  order_id TEXT,
  visit_number INT NOT NULL,
  stamp_number INT NOT NULL,
  cycle_number INT NOT NULL DEFAULT 1,
  action public.reward_action_type NOT NULL DEFAULT 'STAMP_AWARDED',
  approved_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reward_history_reward_fk FOREIGN KEY (franchise_id, cafe_id, reward_id)
    REFERENCES public.rewards(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT reward_history_request_fk FOREIGN KEY (franchise_id, cafe_id, request_id)
    REFERENCES public.reward_verification_requests(franchise_id, cafe_id, id) ON DELETE SET NULL,
  CONSTRAINT reward_history_phone_format CHECK (customer_phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT reward_history_numbers_nonneg CHECK (visit_number >= 0 AND stamp_number >= 0 AND cycle_number >= 1)
);

CREATE TABLE IF NOT EXISTS public.reward_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  reward_id UUID NOT NULL,
  customer_phone TEXT NOT NULL,
  cycle_number INT NOT NULL DEFAULT 1,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  redeemed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  redeemed_by TEXT,
  CONSTRAINT reward_redemptions_reward_fk FOREIGN KEY (franchise_id, cafe_id, reward_id)
    REFERENCES public.rewards(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT reward_redemptions_phone_format CHECK (customer_phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT reward_redemptions_cycle_positive CHECK (cycle_number >= 1)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('reward_stamp_history', 'reward_redemptions');
-- Expected: 2 rows.
