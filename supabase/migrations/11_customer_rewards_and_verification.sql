-- ============================================================================
-- 11_customer_rewards_and_verification.sql
-- ============================================================================
-- Purpose:
--   Creates cafe-scoped customer loyalty progress (customer_rewards) and
--   verification claim queue (reward_verification_requests). Fixes the legacy
--   global UNIQUE(customer_phone) so customers have isolated loyalty progress
--   per cafe.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 02_profiles_and_user_roles.sql,
--   09_orders_and_order_items.sql, 10_rewards_and_reward_activities.sql.
--
-- Execution Order:
--   Step 11 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.customer_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  reward_id UUID NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT,
  current_visit_count INT NOT NULL DEFAULT 0,
  current_stamp_count INT NOT NULL DEFAULT 0,
  cycle_number INT NOT NULL DEFAULT 1,
  status public.customer_reward_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT customer_rewards_reward_fk FOREIGN KEY (franchise_id, cafe_id, reward_id)
    REFERENCES public.rewards(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT customer_rewards_cafe_phone_key UNIQUE (cafe_id, customer_phone),
  CONSTRAINT customer_rewards_phone_format CHECK (customer_phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT customer_rewards_counts_nonneg CHECK (current_visit_count >= 0 AND current_stamp_count >= 0),
  CONSTRAINT customer_rewards_cycle_positive CHECK (cycle_number >= 1)
);

CREATE TABLE IF NOT EXISTS public.reward_verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  reward_id UUID NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT,
  order_uuid UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  order_id TEXT,
  visit_number INT NOT NULL,
  cycle_number INT NOT NULL DEFAULT 1,
  activity_type public.reward_activity_type NOT NULL,
  request_status public.reward_request_status NOT NULL DEFAULT 'PENDING',
  rejection_reason TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  verified_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_by TEXT,
  CONSTRAINT reward_verif_reward_fk FOREIGN KEY (franchise_id, cafe_id, reward_id)
    REFERENCES public.rewards(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT reward_verif_tenant_id_key UNIQUE (franchise_id, cafe_id, id),
  CONSTRAINT reward_verif_phone_format CHECK (customer_phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT reward_verif_visit_positive CHECK (visit_number >= 1),
  CONSTRAINT reward_verif_cycle_positive CHECK (cycle_number >= 1)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('customer_rewards', 'reward_verification_requests');
-- Expected: 2 rows.
