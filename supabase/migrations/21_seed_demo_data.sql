-- ============================================================================
-- 21_seed_demo_data.sql
-- ============================================================================
-- Purpose:
--   Optional multi-franchise & multi-cafe demonstration seed for validating
--   tenant isolation, dynamic table counts, QR tokens, menus, and rewards on
--   the NEW Supabase project.
--     - Franchise A (Suto Hospitality): Cafe A1 (5 tables), Cafe A2 (12 tables)
--     - Franchise B (Urban Brew Co.): Cafe B1 (8 tables)
--
-- Dependencies:
--   Migrations 01 through 20.
--
-- Execution Order:
--   Step 21 of 22 (Optional — skip if provisioning a blank production DB).
--
-- Idempotency:
--   Safe to execute repeatedly via ON CONFLICT DO NOTHING.
-- ============================================================================

-- 1. Demo Franchises
INSERT INTO public.franchises (id, name, franchise_code, contact_name, contact_email, contact_phone, address, model_id, status) VALUES
  (
    'f1000000-0000-0000-0000-000000000001',
    'Suto Hospitality Group',
    'SUTO-GRP',
    'Franchise Operations A',
    'ops-a@example.com',
    '9876543210',
    'Nagpur Central Avenue',
    'a0000000-0000-0000-0000-000000000003', -- Premium
    'ACTIVE'
  ),
  (
    'f2000000-0000-0000-0000-000000000002',
    'Urban Brew Collective',
    'URBAN-BREW',
    'Franchise Operations B',
    'ops-b@example.com',
    '9876500001',
    'Pune Koregaon Park',
    'a0000000-0000-0000-0000-000000000002', -- Standard
    'ACTIVE'
  )
ON CONFLICT (franchise_code) DO NOTHING;

-- 2. Demo Cafes (Cafe A1, Cafe A2 under Franchise A; Cafe B1 under Franchise B)
INSERT INTO public.cafes (id, franchise_id, name, cafe_code, public_code, address, contact_number, whatsapp_number, status) VALUES
  (
    'ca100000-0000-0000-0000-000000000001',
    'f1000000-0000-0000-0000-000000000001',
    'Suto Cafe — Dharampeth',
    'SUTO-DHP',
    'suto-dharampeth',
    'Dharampeth, Nagpur',
    '9876543211',
    '919876543211',
    'ACTIVE'
  ),
  (
    'ca200000-0000-0000-0000-000000000002',
    'f1000000-0000-0000-0000-000000000001',
    'Suto Cafe — Civil Lines',
    'SUTO-CVL',
    'suto-civil-lines',
    'Civil Lines, Nagpur',
    '9876543212',
    '919876543212',
    'ACTIVE'
  ),
  (
    'cb100000-0000-0000-0000-000000000001',
    'f2000000-0000-0000-0000-000000000002',
    'Urban Brew — KP Flagship',
    'UB-KP01',
    'urban-brew-kp',
    'Lane 7, Koregaon Park, Pune',
    '9876500002',
    '919876500002',
    'ACTIVE'
  )
ON CONFLICT (cafe_code) DO NOTHING;

-- 3. Dynamic Tables + QR Tokens (5 tables for Cafe A1, 12 tables for Cafe A2, 8 tables for Cafe B1)
DO $$
DECLARE
  v_idx INT;
  v_tbl_id UUID;
BEGIN
  -- Cafe A1: 5 tables
  FOR v_idx IN 1..5 LOOP
    INSERT INTO public.cafe_tables (franchise_id, cafe_id, table_number, table_name, capacity)
    VALUES ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', v_idx, format('Table %s', v_idx), 4)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_tbl_id;

    IF v_tbl_id IS NOT NULL THEN
      INSERT INTO public.qr_codes (franchise_id, cafe_id, table_id)
      VALUES ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', v_tbl_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- Cafe A2: 12 tables (proving >10 tables per cafe)
  FOR v_idx IN 1..12 LOOP
    INSERT INTO public.cafe_tables (franchise_id, cafe_id, table_number, table_name, capacity)
    VALUES ('f1000000-0000-0000-0000-000000000001', 'ca200000-0000-0000-0000-000000000002', v_idx, format('Table %s', v_idx), 4)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_tbl_id;

    IF v_tbl_id IS NOT NULL THEN
      INSERT INTO public.qr_codes (franchise_id, cafe_id, table_id)
      VALUES ('f1000000-0000-0000-0000-000000000001', 'ca200000-0000-0000-0000-000000000002', v_tbl_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- Cafe B1: 8 tables
  FOR v_idx IN 1..8 LOOP
    INSERT INTO public.cafe_tables (franchise_id, cafe_id, table_number, table_name, capacity)
    VALUES ('f2000000-0000-0000-0000-000000000002', 'cb100000-0000-0000-0000-000000000001', v_idx, format('Deck %s', v_idx), 4)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_tbl_id;

    IF v_tbl_id IS NOT NULL THEN
      INSERT INTO public.qr_codes (franchise_id, cafe_id, table_id)
      VALUES ('f2000000-0000-0000-0000-000000000002', 'cb100000-0000-0000-0000-000000000001', v_tbl_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- 4. Sample Categories & Items per Cafe (preserving Suto Cafe classic items in Cafe A1)
INSERT INTO public.categories (id, franchise_id, cafe_id, name, icon, display_order) VALUES
  ('c1100000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'Burgers', '🍔', 1),
  ('c1100000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'Cold Beverages', '🥤', 2),
  ('c2100000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'ca200000-0000-0000-0000-000000000002', 'Burgers', '🍔', 1),
  ('c3100000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000002', 'cb100000-0000-0000-0000-000000000001', 'Artisan Coffee', '☕', 1)
ON CONFLICT DO NOTHING;

INSERT INTO public.menu_items (id, franchise_id, cafe_id, category_id, name, description, price, is_veg, is_available) VALUES
  ('11100000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'c1100000-0000-0000-0000-000000000001', 'Aloo Tikki Burger', 'Crisp potato tikki patty with fresh veggies', 79.00, TRUE, TRUE),
  ('11100000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'c1100000-0000-0000-0000-000000000002', 'Thick Cold Coffee', 'Extra thick and creamy', 89.00, TRUE, TRUE),
  ('21100000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'ca200000-0000-0000-0000-000000000002', 'c2100000-0000-0000-0000-000000000001', 'Paneer Tikka Burger', 'Grilled paneer tikka patty', 129.00, TRUE, TRUE),
  ('31100000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000002', 'cb100000-0000-0000-0000-000000000001', 'c3100000-0000-0000-0000-000000000001', 'Pour Over V60', 'Single-estate Chikmagalur roast', 160.00, TRUE, TRUE)
ON CONFLICT DO NOTHING;

-- 5. Sample Reward Campaigns per Cafe
INSERT INTO public.rewards (id, franchise_id, cafe_id, name, description, required_visits, is_active) VALUES
  ('d1000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'Free Thick Cold Coffee', 'Complete 5 verified visits to unlock a free Thick Cold Coffee!', 5, TRUE),
  ('d2000000-0000-0000-0000-000000000002', 'f2000000-0000-0000-0000-000000000002', 'cb100000-0000-0000-0000-000000000001', 'Free Pour Over Coffee', 'Collect 5 stamps for a complimentary V60 Pour Over!', 5, TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO public.reward_activities (franchise_id, cafe_id, reward_id, visit_number, activity_type, title, description, external_url) VALUES
  ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 1, 'GOOGLE_REVIEW', 'Review Suto Cafe Dharampeth on Google', 'Leave a review on Google Maps and request verification.', 'https://maps.google.com'),
  ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 2, 'INSTAGRAM_FOLLOW', 'Follow @sutocafe_dharampeth', 'Follow us on Instagram and request verification.', 'https://instagram.com'),
  ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 3, 'INSTAGRAM_STORY', 'Share an Instagram Story', 'Tag us in your cafe story!', 'https://instagram.com'),
  ('f1000000-0000-0000-0000-000000000001', 'ca100000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 4, 'VISIT_VERIFICATION', 'Visit & Dine In', 'Place your order and claim stamp #4.', NULL),
  ('f2000000-0000-0000-0000-000000000002', 'cb100000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000002', 1, 'GOOGLE_REVIEW', 'Review Urban Brew KP', 'Share your experience on Google and claim your first stamp.', 'https://maps.google.com')
ON CONFLICT (reward_id, visit_number) DO NOTHING;

-- Verification Query (Read-Only):
-- SELECT c.name, COUNT(t.id) AS tables_count
-- FROM public.cafes c LEFT JOIN public.cafe_tables t ON t.cafe_id = c.id
-- GROUP BY c.id, c.name ORDER BY c.name;
-- Expected: Suto Cafe Dharampeth=5, Suto Cafe Civil Lines=12, Urban Brew KP=8.
