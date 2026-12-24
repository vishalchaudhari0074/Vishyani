-- ============================================================================
-- 14_indexes_and_constraints.sql
-- ============================================================================
-- Purpose:
--   Creates performance indexes, partial unique constraints (soft-delete
--   friendly), and active QR / pending-claim invariants across all tables.
--
-- Dependencies:
--   Migrations 01 through 13.
--
-- Execution Order:
--   Step 14 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly (CREATE UNIQUE INDEX IF NOT EXISTS / CREATE INDEX IF NOT EXISTS).
-- ============================================================================

-- User & membership lookups
CREATE INDEX IF NOT EXISTS idx_user_roles_user_active
  ON public.user_roles (user_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_franchise_members_user_active
  ON public.franchise_members (user_id, franchise_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_cafe_members_user_active
  ON public.cafe_members (user_id, cafe_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_cafe_members_franchise_cafe
  ON public.cafe_members (franchise_id, cafe_id);

-- Franchises & Cafes
CREATE INDEX IF NOT EXISTS idx_franchises_status_model
  ON public.franchises (status, model_id);

CREATE INDEX IF NOT EXISTS idx_cafes_franchise_status
  ON public.cafes (franchise_id, status);

-- Tables & QR codes
CREATE UNIQUE INDEX IF NOT EXISTS uq_cafe_tables_active_number
  ON public.cafe_tables (cafe_id, table_number)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cafe_tables_cafe_status
  ON public.cafe_tables (cafe_id, status)
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_qr_codes_one_active_per_table
  ON public.qr_codes (table_id)
  WHERE is_active = TRUE AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_qr_codes_token_active
  ON public.qr_codes (qr_token)
  WHERE is_active = TRUE AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_qr_codes_cafe_table
  ON public.qr_codes (cafe_id, table_id, created_at DESC);

-- Categories & Menu Items
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_cafe_name_active
  ON public.categories (cafe_id, LOWER(TRIM(name)))
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_categories_cafe_order
  ON public.categories (cafe_id, display_order)
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_menu_items_cafe_cat_name_active
  ON public.menu_items (cafe_id, category_id, LOWER(TRIM(name)))
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_menu_items_cafe_category
  ON public.menu_items (cafe_id, category_id, is_available)
  WHERE archived_at IS NULL;

-- Orders & Order Items (eliminates sequential scans on live dashboard, tracking, and reports)
CREATE INDEX IF NOT EXISTS idx_orders_cafe_created_desc
  ON public.orders (cafe_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_franchise_created_desc
  ON public.orders (franchise_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_cafe_status
  ON public.orders (cafe_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_table_active_status
  ON public.orders (table_id, status)
  WHERE status IN ('New', 'Accepted', 'Preparing', 'Ready');

CREATE INDEX IF NOT EXISTS idx_orders_cafe_customer_phone
  ON public.orders (cafe_id, customer_phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_cafe_id
  ON public.order_items (cafe_id);

-- Rewards System
CREATE UNIQUE INDEX IF NOT EXISTS uq_rewards_one_active_per_cafe
  ON public.rewards (cafe_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_customer_rewards_cafe_phone
  ON public.customer_rewards (cafe_id, customer_phone);

CREATE UNIQUE INDEX IF NOT EXISTS uq_reward_verif_one_pending_per_cycle
  ON public.reward_verification_requests (cafe_id, reward_id, customer_phone, cycle_number)
  WHERE request_status = 'PENDING';

CREATE UNIQUE INDEX IF NOT EXISTS uq_reward_verif_one_approved_per_visit
  ON public.reward_verification_requests (cafe_id, reward_id, customer_phone, cycle_number, visit_number)
  WHERE request_status = 'APPROVED';

CREATE INDEX IF NOT EXISTS idx_reward_verif_cafe_status_submitted
  ON public.reward_verification_requests (cafe_id, request_status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_reward_verif_cafe_phone
  ON public.reward_verification_requests (cafe_id, customer_phone);

CREATE INDEX IF NOT EXISTS idx_reward_stamp_history_cafe_phone
  ON public.reward_stamp_history (cafe_id, customer_phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reward_redemptions_cafe_phone
  ON public.reward_redemptions (cafe_id, customer_phone, redeemed_at DESC);

-- Notifications & Activity Logs
CREATE INDEX IF NOT EXISTS idx_notifications_cafe_created
  ON public.notifications (cafe_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_franchise_created
  ON public.notifications (franchise_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_desc
  ON public.activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_franchise_created
  ON public.activity_logs (franchise_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_cafe_created
  ON public.activity_logs (cafe_id, created_at DESC);

-- Verification Query (Read-Only):
-- SELECT indexname, tablename FROM pg_indexes
-- WHERE schemaname = 'public' AND indexname LIKE 'idx_%' OR indexname LIKE 'uq_%'
-- ORDER BY tablename, indexname;
-- Expected: 30+ custom performance and uniqueness indexes across all tenant tables.
