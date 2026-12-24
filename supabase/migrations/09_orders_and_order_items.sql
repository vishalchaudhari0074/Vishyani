-- ============================================================================
-- 09_orders_and_order_items.sql
-- ============================================================================
-- Purpose:
--   Creates cafe-scoped orders and order_items tables. Links orders to
--   cafe_tables and qr_codes with ON DELETE SET NULL plus immutable snapshot
--   columns so deleting/archiving tables or revoking QR codes never deletes
--   or corrupts historical orders.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 05_cafes_and_cafe_members.sql,
--   07_cafe_tables_and_qr_codes.sql, 08_categories_and_menu_items.sql.
--
-- Execution Order:
--   Step 9 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  table_id UUID REFERENCES public.cafe_tables(id) ON DELETE SET NULL,
  qr_code_id UUID REFERENCES public.qr_codes(id) ON DELETE SET NULL,
  order_number TEXT NOT NULL,
  table_number_snapshot INT NOT NULL,
  table_name_snapshot TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  status public.order_status NOT NULL DEFAULT 'New',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT orders_cafe_fk FOREIGN KEY (franchise_id, cafe_id)
    REFERENCES public.cafes(franchise_id, id) ON DELETE RESTRICT,
  CONSTRAINT orders_tenant_id_key UNIQUE (franchise_id, cafe_id, id),
  CONSTRAINT orders_cafe_order_number_key UNIQUE (cafe_id, order_number),
  CONSTRAINT orders_table_snapshot_positive CHECK (table_number_snapshot >= 1),
  CONSTRAINT orders_customer_name_nonempty CHECK (LENGTH(TRIM(customer_name)) >= 2),
  CONSTRAINT orders_customer_phone_format CHECK (customer_phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT orders_subtotal_nonneg CHECK (subtotal >= 0),
  CONSTRAINT orders_total_nonneg CHECK (total_amount >= 0)
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL,
  order_id UUID NOT NULL,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  quantity INT NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  is_veg_snapshot BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT order_items_order_fk FOREIGN KEY (franchise_id, cafe_id, order_id)
    REFERENCES public.orders(franchise_id, cafe_id, id) ON DELETE CASCADE,
  CONSTRAINT order_items_unit_price_nonneg CHECK (unit_price >= 0),
  CONSTRAINT order_items_quantity_positive CHECK (quantity > 0),
  CONSTRAINT order_items_subtotal_nonneg CHECK (subtotal >= 0)
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('orders', 'order_items');
-- Expected: 2 rows.
