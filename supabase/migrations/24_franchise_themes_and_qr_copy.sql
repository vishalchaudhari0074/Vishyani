-- ============================================================================
-- 24_franchise_themes_and_qr_copy.sql
-- ============================================================================
-- Purpose:
--   1. Changes the default QR card footer copy from 'Scan to Order on WhatsApp'
--      to 'Scan to Order' (and migrates existing cafe_settings rows with the
--      old default string).
--   2. Adds Franchise-level branding & theme inheritance across:
--      - get_my_auth_context()
--      - resolve_qr_menu_context()
--      - tg_create_default_cafe_settings()
--      - update_franchise_branding() RPC (with optional bulk apply to cafes)
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

-- 1. Update QR card footer default & existing default rows
ALTER TABLE public.cafe_settings
  ALTER COLUMN qr_footer_text SET DEFAULT 'Scan to Order';

UPDATE public.cafe_settings
SET qr_footer_text = 'Scan to Order',
    updated_at = NOW()
WHERE qr_footer_text = 'Scan to Order on WhatsApp';

-- 2. Inherit parent franchise branding_config when creating new cafes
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
    accent_color,
    highlight_color,
    qr_footer_text,
    qr_card_config
  )
  VALUES (
    NEW.franchise_id,
    NEW.id,
    COALESCE(NULLIF(v_branding ->> 'tagline', ''), 'Scan · Order · Enjoy'),
    COALESCE(NULLIF(v_branding ->> 'primary_color', ''), '#132043'),
    COALESCE(NULLIF(v_branding ->> 'accent_color', ''), '#2f5fde'),
    COALESCE(NULLIF(v_branding ->> 'highlight_color', ''), '#f4b400'),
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

-- 3. Include branding_config in get_my_auth_context()
CREATE OR REPLACE FUNCTION public.get_my_auth_context()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_is_master BOOLEAN;
  v_franchises JSONB;
  v_cafes JSONB;
  v_primary_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('authenticated', FALSE, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('authenticated', FALSE, 'error', 'Profile not provisioned');
  END IF;

  IF NOT v_profile.is_active THEN
    RETURN jsonb_build_object(
      'authenticated', FALSE,
      'suspended', TRUE,
      'error', COALESCE(v_profile.suspended_reason, 'Your account has been suspended.')
    );
  END IF;

  UPDATE public.profiles SET last_login_at = NOW() WHERE id = v_uid;

  v_is_master := public.is_master_admin(v_uid);

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'franchise_id', f.id,
    'name', f.name,
    'franchise_code', f.franchise_code,
    'logo_url', f.logo_url,
    'status', f.status,
    'branding_config', COALESCE(f.branding_config, '{}'::jsonb),
    'model_id', m.id,
    'model_name', m.name,
    'model_code', m.code,
    'max_cafes', m.max_cafes,
    'max_tables_per_cafe', m.max_tables_per_cafe,
    'role', fm.role,
    'features', (
      SELECT COALESCE(jsonb_object_agg(mod.module_key, public.has_franchise_feature(f.id, mod.module_key)), '{}'::jsonb)
      FROM public.feature_modules mod
    )
  )), '[]'::jsonb)
  INTO v_franchises
  FROM public.franchise_members fm
  JOIN public.franchises f ON f.id = fm.franchise_id
  JOIN public.franchise_models m ON m.id = f.model_id
  WHERE fm.user_id = v_uid AND fm.is_active = TRUE AND f.status <> 'ARCHIVED';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'cafe_id', c.id,
    'franchise_id', c.franchise_id,
    'franchise_name', f.name,
    'franchise_status', f.status,
    'name', c.name,
    'cafe_code', c.cafe_code,
    'public_code', c.public_code,
    'logo_url', c.logo_url,
    'whatsapp_number', c.whatsapp_number,
    'opening_hours', c.opening_hours,
    'timezone', c.timezone,
    'status', c.status,
    'branding_config', jsonb_build_object(
      'primary_color', COALESCE(NULLIF(cs.primary_color, ''), NULLIF(f.branding_config ->> 'primary_color', ''), '#132043'),
      'accent_color', COALESCE(NULLIF(cs.accent_color, ''), NULLIF(f.branding_config ->> 'accent_color', ''), '#2f5fde'),
      'highlight_color', COALESCE(NULLIF(cs.highlight_color, ''), NULLIF(f.branding_config ->> 'highlight_color', ''), '#f4b400'),
      'paper_color', COALESCE(NULLIF(cs.qr_card_config ->> 'paper_color', ''), NULLIF(f.branding_config ->> 'paper_color', ''), '#f5f6fa'),
      'tagline', COALESCE(NULLIF(cs.tagline, ''), NULLIF(f.branding_config ->> 'tagline', ''), 'Scan · Order · Enjoy')
    ),
    'role', cm.role,
    'permissions', cm.permissions,
    'max_tables', m.max_tables_per_cafe,
    'features', (
      SELECT COALESCE(jsonb_object_agg(mod.module_key, public.has_cafe_feature(c.id, mod.module_key)), '{}'::jsonb)
      FROM public.feature_modules mod
    )
  )), '[]'::jsonb)
  INTO v_cafes
  FROM public.cafe_members cm
  JOIN public.cafes c ON c.id = cm.cafe_id
  JOIN public.franchises f ON f.id = c.franchise_id
  JOIN public.franchise_models m ON m.id = f.model_id
  LEFT JOIN public.cafe_settings cs ON cs.cafe_id = c.id
  WHERE cm.user_id = v_uid AND cm.is_active = TRUE AND c.status <> 'ARCHIVED';

  IF v_is_master THEN
    v_primary_role := 'master_admin';
  ELSIF jsonb_array_length(v_franchises) > 0 THEN
    v_primary_role := 'franchise_admin';
  ELSIF jsonb_array_length(v_cafes) > 0 THEN
    v_primary_role := v_cafes -> 0 ->> 'role';
  ELSE
    v_primary_role := NULL;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', TRUE,
    'user', jsonb_build_object(
      'id', v_profile.id,
      'email', v_profile.email,
      'full_name', v_profile.full_name,
      'phone', v_profile.phone
    ),
    'primary_role', v_primary_role,
    'is_master_admin', v_is_master,
    'franchises', v_franchises,
    'cafes', v_cafes
  );
END;
$$;

-- 4. Update resolve_qr_menu_context() to include paperColor & franchise fallback colors
CREATE OR REPLACE FUNCTION public.resolve_qr_menu_context(
  p_cafe_public_code TEXT,
  p_table_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_qr RECORD;
  v_settings public.cafe_settings%ROWTYPE;
  v_categories JSONB;
  v_menu_items JSONB;
  v_rewards_enabled BOOLEAN;
BEGIN
  IF COALESCE(TRIM(p_cafe_public_code), '') = '' OR COALESCE(TRIM(p_table_token), '') = '' THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'Missing cafe or table QR identifier.');
  END IF;

  SELECT
    q.id AS qr_code_id,
    q.is_active AS qr_active,
    q.revoked_at AS qr_revoked_at,
    t.id AS table_id,
    t.table_number,
    t.table_name,
    t.is_active AS table_active,
    t.archived_at AS table_archived_at,
    c.id AS cafe_id,
    c.name AS cafe_name,
    c.public_code,
    c.logo_url,
    c.address,
    c.contact_number,
    c.whatsapp_number,
    c.opening_hours,
    c.timezone,
    c.status AS cafe_status,
    f.id AS franchise_id,
    f.name AS franchise_name,
    f.status AS franchise_status,
    COALESCE(f.branding_config, '{}'::jsonb) AS franchise_branding
  INTO v_qr
  FROM public.qr_codes q
  JOIN public.cafe_tables t ON t.id = q.table_id
  JOIN public.cafes c ON c.id = q.cafe_id
  JOIN public.franchises f ON f.id = c.franchise_id
  WHERE c.public_code = LOWER(TRIM(p_cafe_public_code))
    AND q.qr_token = TRIM(p_table_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'Invalid QR code. Please scan the table QR code.');
  END IF;

  IF v_qr.franchise_status <> 'ACTIVE' OR v_qr.cafe_status <> 'ACTIVE' THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'This cafe is currently unavailable for ordering.');
  END IF;

  IF NOT v_qr.table_active OR v_qr.table_archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'This table is currently inactive.');
  END IF;

  IF NOT v_qr.qr_active OR v_qr.qr_revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'This QR code has been revoked. Please scan the latest QR on your table.');
  END IF;

  IF NOT public.has_cafe_feature(v_qr.cafe_id, 'qr_ordering') THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'QR ordering is currently disabled for this cafe.');
  END IF;

  SELECT * INTO v_settings FROM public.cafe_settings WHERE cafe_id = v_qr.cafe_id;
  v_rewards_enabled := public.has_cafe_feature(v_qr.cafe_id, 'rewards');

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', cat.id,
    'name', cat.name,
    'icon', cat.icon,
    'sortOrder', cat.display_order
  ) ORDER BY cat.display_order ASC, cat.name ASC), '[]'::jsonb)
  INTO v_categories
  FROM public.categories cat
  WHERE cat.cafe_id = v_qr.cafe_id AND cat.is_active = TRUE AND cat.archived_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', mi.id,
    'categoryId', mi.category_id,
    'name', mi.name,
    'description', mi.description,
    'price', mi.price,
    'isVeg', mi.is_veg,
    'isAvailable', mi.is_available,
    'imageUrl', mi.image_url
  ) ORDER BY mi.created_at ASC, mi.name ASC), '[]'::jsonb)
  INTO v_menu_items
  FROM public.menu_items mi
  JOIN public.categories cat ON cat.id = mi.category_id
  WHERE mi.cafe_id = v_qr.cafe_id
    AND mi.archived_at IS NULL
    AND cat.is_active = TRUE
    AND cat.archived_at IS NULL;

  RETURN jsonb_build_object(
    'valid', TRUE,
    'cafe', jsonb_build_object(
      'id', v_qr.cafe_id,
      'franchiseId', v_qr.franchise_id,
      'franchiseName', v_qr.franchise_name,
      'name', v_qr.cafe_name,
      'publicCode', v_qr.public_code,
      'logoUrl', v_qr.logo_url,
      'address', v_qr.address,
      'contactNumber', v_qr.contact_number,
      'whatsappNumber', v_qr.whatsapp_number,
      'openingHours', v_qr.opening_hours,
      'timezone', v_qr.timezone,
      'tagline', COALESCE(NULLIF(v_settings.tagline, ''), NULLIF(v_qr.franchise_branding ->> 'tagline', ''), 'Scan · Order · Enjoy'),
      'currencySymbol', COALESCE(v_settings.currency_symbol, '₹'),
      'primaryColor', COALESCE(NULLIF(v_settings.primary_color, ''), NULLIF(v_qr.franchise_branding ->> 'primary_color', ''), '#132043'),
      'accentColor', COALESCE(NULLIF(v_settings.accent_color, ''), NULLIF(v_qr.franchise_branding ->> 'accent_color', ''), '#2f5fde'),
      'highlightColor', COALESCE(NULLIF(v_settings.highlight_color, ''), NULLIF(v_qr.franchise_branding ->> 'highlight_color', ''), '#f4b400'),
      'paperColor', COALESCE(NULLIF(v_settings.qr_card_config ->> 'paper_color', ''), NULLIF(v_qr.franchise_branding ->> 'paper_color', ''), '#f5f6fa'),
      'customerSettings', COALESCE(v_settings.customer_settings, '{}'::jsonb),
      'rewardsEnabled', v_rewards_enabled
    ),
    'table', jsonb_build_object(
      'id', v_qr.table_id,
      'qrCodeId', v_qr.qr_code_id,
      'tableNumber', v_qr.table_number,
      'tableName', NULLIF(v_qr.table_name, '')
    ),
    'categories', v_categories,
    'menuItems', v_menu_items
  );
END;
$$;

-- 5. Add Franchise Branding RPC
CREATE OR REPLACE FUNCTION public.update_franchise_branding(
  p_franchise_id UUID,
  p_branding_config JSONB,
  p_logo_url TEXT DEFAULT NULL,
  p_apply_to_cafes BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_clean JSONB;
  v_primary TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'primary_color'), ''), '#132043');
  v_accent TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'accent_color'), ''), '#2f5fde');
  v_highlight TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'highlight_color'), ''), '#f4b400');
  v_paper TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'paper_color'), ''), '#f5f6fa');
  v_tagline TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'tagline'), ''), 'Scan · Order · Enjoy');
BEGIN
  IF NOT (public.is_master_admin(v_uid) OR public.is_franchise_admin(p_franchise_id, v_uid)) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  v_clean := jsonb_build_object(
    'primary_color', v_primary,
    'accent_color', v_accent,
    'highlight_color', v_highlight,
    'paper_color', v_paper,
    'tagline', v_tagline
  );

  UPDATE public.franchises
  SET branding_config = v_clean,
      logo_url = CASE WHEN p_logo_url IS NOT NULL THEN NULLIF(TRIM(p_logo_url), '') ELSE logo_url END,
      updated_at = NOW()
  WHERE id = p_franchise_id;

  IF p_apply_to_cafes THEN
    UPDATE public.cafe_settings
    SET primary_color = v_primary,
        accent_color = v_accent,
        highlight_color = v_highlight,
        tagline = v_tagline,
        qr_card_config = COALESCE(qr_card_config, '{}'::jsonb) || jsonb_build_object('paper_color', v_paper),
        updated_at = NOW()
    WHERE franchise_id = p_franchise_id;
  END IF;

  RETURN jsonb_build_object('success', TRUE, 'branding_config', v_clean);
END;
$$;

REVOKE ALL ON FUNCTION public.update_franchise_branding(UUID, JSONB, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_franchise_branding(UUID, JSONB, TEXT, BOOLEAN) TO authenticated;
