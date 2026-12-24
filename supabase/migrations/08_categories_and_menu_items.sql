-- ============================================================================
-- 08_categories_and_menu_items.sql
-- ============================================================================
-- Purpose:
--   Creates cafe-scoped categories and menu_items tables. Replaces global
--   unique category names with per-cafe uniqueness and changes menu_items
--   category FK from ON DELETE CASCADE to ON DELETE RESTRICT to prevent
--   accidental bulk item deletion.
--
-- Dependencies:
--   05_cafes_and_cafe_members.sql.
--
-- Execution Order:
--   Step 8 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🍽️',
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT categories_cafe_fk FOREIGN KEY (franchise_id, cafe_id)
    REFERENCES public.cafes(franchise_id, id) ON DELETE CASCADE,
  CONSTRAINT categories_tenant_id_key UNIQUE (franchise_id, cafe_id, id),
  CONSTRAINT categories_name_length CHECK (LENGTH(TRIM(name)) BETWEEN 2 AND 60),
  CONSTRAINT categories_display_order_nonneg CHECK (display_order >= 0)
);

CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  category_id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price DECIMAL(10, 2) NOT NULL,
  image_url TEXT,
  is_veg BOOLEAN NOT NULL DEFAULT TRUE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT menu_items_category_fk FOREIGN KEY (franchise_id, cafe_id, category_id)
    REFERENCES public.categories(franchise_id, cafe_id, id) ON DELETE RESTRICT,
  CONSTRAINT menu_items_tenant_id_key UNIQUE (franchise_id, cafe_id, id),
  CONSTRAINT menu_items_name_length CHECK (LENGTH(TRIM(name)) BETWEEN 2 AND 100),
  CONSTRAINT menu_items_price_positive CHECK (price > 0)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('categories', 'menu_items');
-- Expected: 2 rows.
