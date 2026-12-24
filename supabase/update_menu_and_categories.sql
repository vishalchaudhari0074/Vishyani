-- ============================================================
-- SUTO CAFE — NON-DESTRUCTIVE MENU & CATEGORY UPDATE SCRIPT
-- Safe to run on an existing Supabase database.
-- Preserves all existing orders, order_items, tables, and IDs.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- A. DATABASE STRUCTURE CHANGES
-- No structural table/column changes are required; public.categories
-- already includes id, name (UNIQUE), icon, display_order, created_at
-- and public.menu_items already references categories(id).
-- ------------------------------------------------------------

-- ------------------------------------------------------------
-- B. NEW CATEGORIES (Idempotent via ON CONFLICT (name) DO NOTHING)
-- ------------------------------------------------------------
INSERT INTO public.categories (id, name, icon, display_order) VALUES
  ('c1500000-0000-0000-0000-000000000015', 'Smoothie', '🍓', 15),
  ('c1600000-0000-0000-0000-000000000016', 'Wrap & Rolls', '🌯', 16),
  ('c1700000-0000-0000-0000-000000000017', 'Momos (Half)', '🥟', 17)
ON CONFLICT (name) DO NOTHING;

-- ------------------------------------------------------------
-- C. UPDATED CATEGORIES
-- All 14 existing categories match; no renames required.
-- ------------------------------------------------------------

-- ------------------------------------------------------------
-- D. NEW MENU ITEMS & F. CATEGORY-ITEM RELATIONSHIPS
-- Looks up category_id by category name and prevents duplicates
-- using WHERE NOT EXISTS on (category_id, LOWER(name)).
-- Note: Uploaded menu posters do not include item descriptions,
-- so description is stored as NULL (or empty) rather than invented.
-- ------------------------------------------------------------

-- 1. Burger: Paneer Tikka Burger (Rs. 129)
INSERT INTO public.menu_items (category_id, name, description, price, is_veg, is_available)
SELECT c.id, 'Paneer Tikka Burger', NULL, 129.00, true, true
FROM public.categories c
WHERE LOWER(c.name) IN ('burger', 'burgers')
  AND NOT EXISTS (
    SELECT 1 FROM public.menu_items m
    WHERE m.category_id = c.id AND LOWER(m.name) = LOWER('Paneer Tikka Burger')
  )
LIMIT 1;

-- 2. Sandwich: Paneer Sandwich (Rs. 129)
INSERT INTO public.menu_items (category_id, name, description, price, is_veg, is_available)
SELECT c.id, 'Paneer Sandwich', NULL, 129.00, true, true
FROM public.categories c
WHERE LOWER(c.name) = 'sandwich'
  AND NOT EXISTS (
    SELECT 1 FROM public.menu_items m
    WHERE m.category_id = c.id AND LOWER(m.name) = LOWER('Paneer Sandwich')
  );

-- 3. Smoothie (5 items @ Rs. 139)
INSERT INTO public.menu_items (category_id, name, description, price, is_veg, is_available)
SELECT c.id, v.name, NULL, v.price, true, true
FROM public.categories c
CROSS JOIN (
  VALUES
    ('Red Blood', 139.00),
    ('Mango Coconut', 139.00),
    ('Fresh Fruit', 139.00),
    ('Mango Mojito', 139.00),
    ('Kiwi Smoothie', 139.00)
) AS v(name, price)
WHERE LOWER(c.name) = 'smoothie'
  AND NOT EXISTS (
    SELECT 1 FROM public.menu_items m
    WHERE m.category_id = c.id AND LOWER(m.name) = LOWER(v.name)
  );

-- 4. Wrap & Rolls (2 items)
INSERT INTO public.menu_items (category_id, name, description, price, is_veg, is_available)
SELECT c.id, v.name, NULL, v.price, true, true
FROM public.categories c
CROSS JOIN (
  VALUES
    ('Veg Falafel Wrap', 99.00),
    ('Cheese Paneer Wrap', 119.00)
) AS v(name, price)
WHERE LOWER(c.name) = 'wrap & rolls'
  AND NOT EXISTS (
    SELECT 1 FROM public.menu_items m
    WHERE m.category_id = c.id AND LOWER(m.name) = LOWER(v.name)
  );

-- 5. Momos (Half) (4 items — Steam/Fry variants modeled cleanly like Hot Coffee Half/Full)
INSERT INTO public.menu_items (category_id, name, description, price, is_veg, is_available)
SELECT c.id, v.name, NULL, v.price, true, true
FROM public.categories c
CROSS JOIN (
  VALUES
    ('Veg Momos (Steam - Half)', 59.00),
    ('Veg Momos (Fry - Half)', 69.00),
    ('Paneer Momos (Steam - Half)', 79.00),
    ('Paneer Momos (Fry - Half)', 89.00)
) AS v(name, price)
WHERE LOWER(c.name) = 'momos (half)'
  AND NOT EXISTS (
    SELECT 1 FROM public.menu_items m
    WHERE m.category_id = c.id AND LOWER(m.name) = LOWER(v.name)
  );

-- ------------------------------------------------------------
-- E. UPDATED MENU ITEMS (Tea price updates: Rs. 20 -> Rs. 25)
-- ------------------------------------------------------------
UPDATE public.menu_items m
SET price = 25.00
FROM public.categories c
WHERE m.category_id = c.id
  AND LOWER(c.name) = 'tea'
  AND LOWER(m.name) IN ('ginger tea', 'masala tea', 'elaichi tea')
  AND m.price <> 25.00;

COMMIT;

-- ------------------------------------------------------------
-- G. OPTIONAL CLEANUP (COMMENTED OUT BY DEFAULT — SAFE INACTIVE APPROACH)
-- Combos category does not appear in the two uploaded menu posters.
-- Uncomment below ONLY if you want to mark Combos items unavailable
-- without deleting existing records or breaking order history:
--
-- UPDATE public.menu_items m
-- SET is_available = false
-- FROM public.categories c
-- WHERE m.category_id = c.id
--   AND LOWER(c.name) = 'combos';
-- ------------------------------------------------------------

-- Verification query (read-only)
SELECT c.display_order, c.name AS category_name, COUNT(m.id) AS item_count
FROM public.categories c
LEFT JOIN public.menu_items m ON m.category_id = c.id
GROUP BY c.id, c.display_order, c.name
ORDER BY c.display_order, c.name;
