-- ============================================================================
-- supabase/tests/rls_and_integrity_tests.sql
-- ============================================================================
-- Purpose:
--   Direct PostgreSQL verification script for Tenant Isolation (Phase 10.F)
--   and Data Integrity (Phase 10.G). Run inside a rolled-back transaction
--   (BEGIN ... ROLLBACK) in the NEW Supabase SQL Editor or local psql.
-- ============================================================================

BEGIN;

-- 1. Verify Data Integrity Constraints
DO $$
DECLARE
  v_caught BOOLEAN := FALSE;
BEGIN
  -- 1a. Duplicate cafe_code must fail
  BEGIN
    INSERT INTO public.cafes (franchise_id, name, cafe_code, public_code)
    VALUES ('f1000000-0000-0000-0000-000000000001', 'Dup', 'SUTO-DHP', 'dup-code-1');
  EXCEPTION WHEN unique_violation THEN
    v_caught := TRUE;
  END;
  ASSERT v_caught, 'Expected duplicate cafe_code to fail';

  -- 1b. Duplicate active table_number within the same cafe must fail
  v_caught := FALSE;
  BEGIN
    INSERT INTO public.cafe_tables (franchise_id, cafe_id, table_number, table_name)
    VALUES ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 1, 'Dup Table 1');
  EXCEPTION WHEN unique_violation THEN
    v_caught := TRUE;
  END;
  ASSERT v_caught, 'Expected duplicate table_number in same cafe to fail';

  -- 1c. Negative menu item price must fail CHECK constraint
  v_caught := FALSE;
  BEGIN
    INSERT INTO public.menu_items (franchise_id, cafe_id, category_id, name, price)
    VALUES ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'c1100000-0000-0000-0000-000000000001', 'Free Bad Item', -10);
  EXCEPTION WHEN check_violation THEN
    v_caught := TRUE;
  END;
  ASSERT v_caught, 'Expected negative price to fail CHECK constraint';
END $$;

-- 2. Verify Anonymous (anon) Cannot Read Protected Customer Records
--    (Blocked either by missing table SELECT privileges [SQLSTATE 42501] or RLS returning 0 rows)
SET LOCAL ROLE anon;
DO $$
DECLARE
  v_cnt INT;
BEGIN
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM public.orders;
    ASSERT v_cnt = 0, 'anon must see 0 rows from orders';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- Table-level privilege denied to anon (expected & strictest protection)
  END;

  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM public.customer_rewards;
    ASSERT v_cnt = 0, 'anon must see 0 rows from customer_rewards';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- Table-level privilege denied to anon (expected & strictest protection)
  END;
END $$;
RESET ROLE;

-- 3. Verify Revoked QR Token Rejects New Orders & Preserves Historical Orders
DO $$
DECLARE
  v_token TEXT;
  v_qr_id UUID;
  v_tbl_id UUID;
  v_res JSONB;
  v_ord_count INT;
BEGIN
  SELECT q.id, q.qr_token, q.table_id INTO v_qr_id, v_token, v_tbl_id
  FROM public.qr_codes q
  WHERE q.cafe_id = 'ca100000-0000-0000-0000-000000000001'
    AND q.is_active = TRUE
  LIMIT 1;

  -- Valid order succeeds
  v_res := public.create_order(
    'suto-dharampeth',
    v_token,
    'Test Guest',
    '9876543210',
    '[{"menuItemId":"11100000-0000-0000-0000-000000000001","quantity":2}]'::jsonb
  );
  ASSERT (v_res ->> 'success')::BOOLEAN = TRUE, format('Valid order should succeed: %s', v_res::TEXT);
  ASSERT (v_res -> 'order' ->> 'totalAmount')::DECIMAL = 158.00, 'Server total must equal 2 * 79 = 158.00';

  -- Revoke QR token
  UPDATE public.qr_codes SET is_active = FALSE, revoked_at = NOW() WHERE id = v_qr_id;

  -- Attempt order on revoked QR must fail
  v_res := public.create_order(
    'suto-dharampeth',
    v_token,
    'Test Guest',
    '9876543210',
    '[{"menuItemId":"11100000-0000-0000-0000-000000000001","quantity":1}]'::jsonb
  );
  ASSERT (v_res ->> 'success')::BOOLEAN = FALSE, 'Revoked QR must reject new orders';

  -- Delete table and verify historical order remains intact with table_id = NULL
  DELETE FROM public.cafe_tables WHERE id = v_tbl_id;
  SELECT COUNT(*) INTO v_ord_count
  FROM public.orders
  WHERE cafe_id = 'ca100000-0000-0000-0000-000000000001'
    AND customer_phone = '9876543210'
    AND table_id IS NULL;
  ASSERT v_ord_count >= 1, 'Historical order must remain intact when table is deleted';
END $$;

ROLLBACK;
