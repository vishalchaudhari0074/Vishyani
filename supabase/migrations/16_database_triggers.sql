-- ============================================================================
-- 16_database_triggers.sql
-- ============================================================================
-- Purpose:
--   Automates updated_at timestamps, default cafe_settings creation on new
--   cafes, automatic table occupancy synchronization on order changes, and
--   backend enforcement of franchise model resource quotas (max_cafes,
--   max_tables_per_cafe).
--
-- Dependencies:
--   Migrations 01 through 15.
--
-- Execution Order:
--   Step 16 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly (CREATE OR REPLACE FUNCTION + DROP TRIGGER IF EXISTS).
-- ============================================================================

-- 1. Automatic updated_at touch trigger
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  v_tbl TEXT;
  v_tables TEXT[] := ARRAY[
    'profiles', 'user_roles', 'franchise_models', 'feature_modules',
    'plan_features', 'franchises', 'franchise_members', 'cafes',
    'cafe_members', 'cafe_settings', 'cafe_tables', 'categories',
    'menu_items', 'orders', 'rewards', 'reward_activities', 'customer_rewards'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();',
      v_tbl, v_tbl
    );
  END LOOP;
END $$;

-- 2. Auto-create default cafe_settings when a new cafe is inserted
CREATE OR REPLACE FUNCTION public.tg_create_default_cafe_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_branding JSONB := '{}'::jsonb;
BEGIN
  SELECT COALESCE(f.branding_config, '{}'::jsonb)
  INTO v_branding
  FROM public.franchises f
  WHERE f.id = NEW.franchise_id;

  INSERT INTO public.cafe_settings (
    franchise_id,
    cafe_id,
    tagline,
    primary_color,
    secondary_color,
    background_color,
    accent_color,
    highlight_color,
    welcome_enabled,
    welcome_custom_override,
    welcome_heading,
    welcome_subtitle,
    welcome_message,
    font_preference,
    animation_style,
    animation_duration,
    qr_footer_text,
    qr_card_config
  )
  VALUES (
    NEW.franchise_id,
    NEW.id,
    COALESCE(NULLIF(v_branding ->> 'tagline', ''), 'Scan · Order · Enjoy'),
    COALESCE(NULLIF(v_branding ->> 'primary_color', ''), '#132043'),
    COALESCE(NULLIF(v_branding ->> 'secondary_color', ''), '#1b2b57'),
    COALESCE(NULLIF(v_branding ->> 'background_color', ''), '#0b132b'),
    COALESCE(NULLIF(v_branding ->> 'accent_color', ''), '#2f5fde'),
    COALESCE(NULLIF(v_branding ->> 'highlight_color', ''), '#f4b400'),
    COALESCE((v_branding ->> 'welcome_enabled')::BOOLEAN, TRUE),
    FALSE,
    COALESCE(NULLIF(v_branding ->> 'welcome_heading', ''), 'Welcome to {cafe_name}'),
    COALESCE(NULLIF(v_branding ->> 'welcome_subtitle', ''), 'Freshly Prepared · Crafted For You'),
    COALESCE(NULLIF(v_branding ->> 'welcome_message', ''), 'Your table is ready. Explore our menu and order effortlessly from your phone.'),
    COALESCE(NULLIF(v_branding ->> 'font_preference', ''), 'display'),
    COALESCE(NULLIF(v_branding ->> 'welcome_animation_style', ''), 'floating_elements'),
    LEAST(GREATEST(COALESCE((v_branding ->> 'welcome_duration_seconds')::NUMERIC, 2.8), 1.0), 8.0),
    'Scan to Order',
    CASE
      WHEN COALESCE(NULLIF(v_branding ->> 'paper_color', ''), '') <> ''
        THEN jsonb_build_object('paper_color', v_branding ->> 'paper_color')
      ELSE '{}'::jsonb
    END
  )
  ON CONFLICT (cafe_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cafes_create_settings ON public.cafes;
CREATE TRIGGER trg_cafes_create_settings
  AFTER INSERT ON public.cafes
  FOR EACH ROW EXECUTE FUNCTION public.tg_create_default_cafe_settings();

-- 3. Enforce max_cafes quota from assigned franchise_model
CREATE OR REPLACE FUNCTION public.tg_enforce_max_cafes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_max_cafes INT;
  v_current_cafes INT;
BEGIN
  IF NEW.status = 'ARCHIVED' THEN
    RETURN NEW;
  END IF;

  SELECT m.max_cafes INTO v_max_cafes
  FROM public.franchises f
  JOIN public.franchise_models m ON m.id = f.model_id
  WHERE f.id = NEW.franchise_id;

  IF v_max_cafes IS NULL THEN
    RAISE EXCEPTION 'Franchise or franchise model not found.';
  END IF;

  SELECT COUNT(*) INTO v_current_cafes
  FROM public.cafes c
  WHERE c.franchise_id = NEW.franchise_id
    AND c.status <> 'ARCHIVED'
    AND c.id <> NEW.id;

  IF v_current_cafes >= v_max_cafes THEN
    RAISE EXCEPTION 'Cafe limit reached (%/%). Upgrade franchise model to add more cafes.', v_current_cafes, v_max_cafes;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cafes_enforce_quota ON public.cafes;
CREATE TRIGGER trg_cafes_enforce_quota
  BEFORE INSERT ON public.cafes
  FOR EACH ROW EXECUTE FUNCTION public.tg_enforce_max_cafes();

-- 4. Enforce max_tables_per_cafe quota from assigned franchise_model
CREATE OR REPLACE FUNCTION public.tg_enforce_max_tables()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_max_tables INT;
  v_current_tables INT;
BEGIN
  IF NEW.archived_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT m.max_tables_per_cafe INTO v_max_tables
  FROM public.franchises f
  JOIN public.franchise_models m ON m.id = f.model_id
  WHERE f.id = NEW.franchise_id;

  IF v_max_tables IS NULL THEN
    RAISE EXCEPTION 'Franchise model not found for table limit check.';
  END IF;

  SELECT COUNT(*) INTO v_current_tables
  FROM public.cafe_tables t
  WHERE t.cafe_id = NEW.cafe_id
    AND t.archived_at IS NULL
    AND t.id <> NEW.id;

  IF v_current_tables >= v_max_tables THEN
    RAISE EXCEPTION 'Table limit reached (%/%). Upgrade franchise model to add more tables.', v_current_tables, v_max_tables;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cafe_tables_enforce_quota ON public.cafe_tables;
CREATE TRIGGER trg_cafe_tables_enforce_quota
  BEFORE INSERT ON public.cafe_tables
  FOR EACH ROW EXECUTE FUNCTION public.tg_enforce_max_tables();

-- 5. Sync cafe_tables.status automatically when orders change (replaces client fetchOrders polling mutation)
CREATE OR REPLACE FUNCTION public.tg_sync_table_occupancy()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_table_id UUID;
  v_has_active BOOLEAN;
  v_is_table_active BOOLEAN;
BEGIN
  v_table_id := COALESCE(NEW.table_id, OLD.table_id);
  IF v_table_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT t.is_active AND t.archived_at IS NULL INTO v_is_table_active
  FROM public.cafe_tables t
  WHERE t.id = v_table_id;

  IF NOT COALESCE(v_is_table_active, FALSE) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.table_id = v_table_id
      AND o.status IN ('New', 'Accepted', 'Preparing', 'Ready')
  ) INTO v_has_active;

  UPDATE public.cafe_tables
  SET status = CASE WHEN v_has_active THEN 'Occupied'::public.table_status ELSE 'Available'::public.table_status END,
      updated_at = NOW()
  WHERE id = v_table_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_sync_table_occupancy ON public.orders;
CREATE TRIGGER trg_orders_sync_table_occupancy
  AFTER INSERT OR UPDATE OF status, table_id OR DELETE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.tg_sync_table_occupancy();

-- Verification Query (Read-Only):
-- SELECT trigger_name, event_object_table FROM information_schema.triggers
-- WHERE trigger_schema = 'public' ORDER BY event_object_table, trigger_name;
-- Expected: updated_at triggers + cafe settings/quota triggers + orders table occupancy trigger.
