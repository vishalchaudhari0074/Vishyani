-- ============================================================================
-- 15_database_functions.sql
-- ============================================================================
-- Purpose:
--   Defines hardened helper functions and transactional SECURITY DEFINER RPCs
--   for authentication context, feature-flag enforcement, QR token resolution,
--   server-priced order creation, loyalty stamp/redemption transactions,
--   dynamic table/QR management, and non-PII multi-level analytics.
--
-- Security Standards:
--   - Every SECURITY DEFINER function pins SET search_path = public, pg_temp.
--   - All table references are schema-qualified (public.*).
--   - Caller identity, active status, tenant membership, role, and module
--     entitlements are verified server-side.
--   - PUBLIC execution is revoked; explicit grants are assigned per function.
--
-- Dependencies:
--   Migrations 01 through 14.
--
-- Execution Order:
--   Step 15 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly (CREATE OR REPLACE FUNCTION).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. INPUT & PHONE HELPERS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_indian_phone(p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean TEXT;
BEGIN
  v_clean := regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g');
  IF LENGTH(v_clean) = 12 AND LEFT(v_clean, 2) = '91' THEN
    v_clean := SUBSTRING(v_clean FROM 3);
  ELSIF LENGTH(v_clean) = 11 AND LEFT(v_clean, 1) = '0' THEN
    v_clean := SUBSTRING(v_clean FROM 2);
  END IF;

  IF v_clean !~ '^[6-9][0-9]{9}$' THEN
    RETURN NULL;
  END IF;
  RETURN v_clean;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. AUTH, ROLE & TENANT MEMBERSHIP HELPERS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_user(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_user_id AND p.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_master_admin(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_active_user(p_user_id)
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = p_user_id
        AND ur.role = 'master_admin'
        AND ur.is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_franchise_admin(p_franchise_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_active_user(p_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.franchise_members fm
      JOIN public.franchises f ON f.id = fm.franchise_id
      WHERE fm.franchise_id = p_franchise_id
        AND fm.user_id = p_user_id
        AND fm.role = 'franchise_admin'
        AND fm.is_active = TRUE
        AND f.status = 'ACTIVE'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_cafe_admin(p_cafe_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_active_user(p_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.cafe_members cm
      JOIN public.cafes c ON c.id = cm.cafe_id
      JOIN public.franchises f ON f.id = c.franchise_id
      WHERE cm.cafe_id = p_cafe_id
        AND cm.user_id = p_user_id
        AND cm.role = 'cafe_admin'
        AND cm.is_active = TRUE
        AND c.status = 'ACTIVE'
        AND f.status = 'ACTIVE'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_cafe_member(p_cafe_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_active_user(p_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.cafe_members cm
      JOIN public.cafes c ON c.id = cm.cafe_id
      JOIN public.franchises f ON f.id = c.franchise_id
      WHERE cm.cafe_id = p_cafe_id
        AND cm.user_id = p_user_id
        AND cm.is_active = TRUE
        AND c.status = 'ACTIVE'
        AND f.status = 'ACTIVE'
    );
$$;

CREATE OR REPLACE FUNCTION public.has_cafe_permission(
  p_cafe_id UUID,
  p_perm TEXT,
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_active_user(p_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.cafe_members cm
      JOIN public.cafes c ON c.id = cm.cafe_id
      JOIN public.franchises f ON f.id = c.franchise_id
      WHERE cm.cafe_id = p_cafe_id
        AND cm.user_id = p_user_id
        AND cm.is_active = TRUE
        AND c.status = 'ACTIVE'
        AND f.status = 'ACTIVE'
        AND (
          cm.role = 'cafe_admin'
          OR COALESCE((cm.permissions ->> p_perm)::BOOLEAN, FALSE) = TRUE
        )
    );
$$;

-- ----------------------------------------------------------------------------
-- 3. FEATURE MODULE & MODEL ENTITLEMENT HELPERS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_franchise_feature(p_franchise_id UUID, p_module_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_global_enabled BOOLEAN;
  v_model_enabled BOOLEAN;
  v_override TEXT;
BEGIN
  SELECT fm.is_globally_enabled INTO v_global_enabled
  FROM public.feature_modules fm
  WHERE fm.module_key = p_module_key;

  IF COALESCE(v_global_enabled, FALSE) = FALSE THEN
    RETURN FALSE;
  END IF;

  SELECT pf.is_enabled, (f.feature_overrides ->> p_module_key)
  INTO v_model_enabled, v_override
  FROM public.franchises f
  JOIN public.franchise_models m ON m.id = f.model_id
  LEFT JOIN public.plan_features pf ON pf.model_id = m.id AND pf.module_key = p_module_key
  WHERE f.id = p_franchise_id AND f.status = 'ACTIVE' AND m.is_active = TRUE;

  IF v_override IS NOT NULL THEN
    RETURN v_override::BOOLEAN;
  END IF;

  RETURN COALESCE(v_model_enabled, FALSE);
END;
$$;

CREATE OR REPLACE FUNCTION public.has_cafe_feature(p_cafe_id UUID, p_module_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_franchise_id UUID;
  v_franchise_allowed BOOLEAN;
  v_cafe_override TEXT;
BEGIN
  SELECT c.franchise_id, (c.feature_config ->> p_module_key)
  INTO v_franchise_id, v_cafe_override
  FROM public.cafes c
  WHERE c.id = p_cafe_id AND c.status = 'ACTIVE';

  IF v_franchise_id IS NULL THEN
    RETURN FALSE;
  END IF;

  v_franchise_allowed := public.has_franchise_feature(v_franchise_id, p_module_key);
  IF NOT v_franchise_allowed THEN
    -- Cafe cannot enable a module that Master Admin disabled for the franchise
    RETURN FALSE;
  END IF;

  IF v_cafe_override IS NOT NULL THEN
    RETURN v_cafe_override::BOOLEAN;
  END IF;

  RETURN TRUE;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. AUTHENTICATED USER CONTEXT RPC
-- ----------------------------------------------------------------------------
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
      'secondary_color', COALESCE(NULLIF(cs.secondary_color, ''), NULLIF(f.branding_config ->> 'secondary_color', ''), '#1b2b57'),
      'background_color', COALESCE(NULLIF(cs.background_color, ''), NULLIF(f.branding_config ->> 'background_color', ''), '#0b132b'),
      'accent_color', COALESCE(NULLIF(cs.accent_color, ''), NULLIF(f.branding_config ->> 'accent_color', ''), '#2f5fde'),
      'highlight_color', COALESCE(NULLIF(cs.highlight_color, ''), NULLIF(f.branding_config ->> 'highlight_color', ''), '#f4b400'),
      'paper_color', COALESCE(NULLIF(cs.qr_card_config ->> 'paper_color', ''), NULLIF(f.branding_config ->> 'paper_color', ''), '#f5f6fa'),
      'tagline', COALESCE(NULLIF(cs.tagline, ''), NULLIF(f.branding_config ->> 'tagline', ''), 'Scan · Order · Enjoy'),
      'franchise_branding', COALESCE(f.branding_config, '{}'::jsonb)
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

-- ----------------------------------------------------------------------------
-- 5. CUSTOMER PUBLIC QR RPCs
-- ----------------------------------------------------------------------------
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
  v_platform public.platform_welcome_settings%ROWTYPE;
  v_categories JSONB;
  v_menu_items JSONB;
  v_rewards_enabled BOOLEAN;
  v_welcome_feature_enabled BOOLEAN;
  v_platform_enabled BOOLEAN := TRUE;
  v_platform_allow_custom BOOLEAN := TRUE;
  v_platform_max_dur NUMERIC := 6.0;
  v_platform_styles TEXT[] := ARRAY['elegant_fade','smooth_zoom','floating_elements','gradient_motion','premium_luxury','minimal'];
  v_franchise_styles TEXT[];
  v_permitted_styles TEXT[];
  v_franchise_welcome_enabled BOOLEAN := TRUE;
  v_franchise_allow_custom BOOLEAN := TRUE;
  v_can_customize BOOLEAN := TRUE;
  v_use_cafe_custom BOOLEAN := FALSE;
  v_welcome_enabled BOOLEAN := TRUE;
  v_welcome_heading TEXT;
  v_welcome_subtitle TEXT;
  v_welcome_message TEXT;
  v_welcome_logo TEXT;
  v_welcome_bg_img TEXT;
  v_welcome_primary TEXT;
  v_welcome_secondary TEXT;
  v_welcome_bg_color TEXT;
  v_welcome_accent TEXT;
  v_welcome_highlight TEXT;
  v_welcome_font TEXT;
  v_welcome_anim TEXT;
  v_welcome_dur NUMERIC;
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
  v_welcome_feature_enabled := public.has_cafe_feature(v_qr.cafe_id, 'welcome_screen');

  SELECT * INTO v_platform FROM public.platform_welcome_settings WHERE id = TRUE;
  IF FOUND THEN
    v_platform_enabled := COALESCE(v_platform.welcome_enabled, TRUE);
    v_platform_allow_custom := COALESCE(v_platform.allow_cafe_customization, TRUE);
    v_platform_max_dur := LEAST(GREATEST(COALESCE(v_platform.max_duration_seconds, 6.0), 1.5), 8.0);
    IF array_length(v_platform.allowed_animation_styles, 1) > 0 THEN
      v_platform_styles := v_platform.allowed_animation_styles;
    END IF;
  END IF;

  v_franchise_welcome_enabled := COALESCE((v_qr.franchise_branding ->> 'welcome_enabled')::BOOLEAN, TRUE);
  v_franchise_allow_custom := COALESCE((v_qr.franchise_branding ->> 'allow_cafe_welcome_customization')::BOOLEAN, TRUE);

  IF jsonb_typeof(v_qr.franchise_branding -> 'allowed_animation_styles') = 'array'
     AND jsonb_array_length(v_qr.franchise_branding -> 'allowed_animation_styles') > 0 THEN
    SELECT ARRAY(
      SELECT s::TEXT
      FROM jsonb_array_elements_text(v_qr.franchise_branding -> 'allowed_animation_styles') AS s
      WHERE s::TEXT = ANY(v_platform_styles)
    ) INTO v_franchise_styles;
    IF array_length(v_franchise_styles, 1) > 0 THEN
      v_permitted_styles := v_franchise_styles;
    ELSE
      v_permitted_styles := v_platform_styles;
    END IF;
  ELSE
    v_permitted_styles := v_platform_styles;
  END IF;

  v_can_customize := v_platform_allow_custom AND v_franchise_allow_custom;
  v_use_cafe_custom := v_can_customize AND COALESCE(v_settings.welcome_custom_override, FALSE);
  v_welcome_enabled := v_platform_enabled
    AND v_franchise_welcome_enabled
    AND v_welcome_feature_enabled
    AND (NOT v_can_customize OR COALESCE(v_settings.welcome_enabled, TRUE));

  v_welcome_primary := COALESCE(
    CASE WHEN v_can_customize THEN NULLIF(v_settings.primary_color, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'primary_color', ''),
    NULLIF(v_platform.default_primary_color, ''),
    '#132043'
  );
  v_welcome_secondary := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.secondary_color, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'secondary_color', ''),
    NULLIF(v_platform.default_secondary_color, ''),
    '#1b2b57'
  );
  v_welcome_bg_color := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.background_color, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'background_color', ''),
    NULLIF(v_platform.default_background_color, ''),
    '#0b132b'
  );
  v_welcome_accent := COALESCE(
    CASE WHEN v_can_customize THEN NULLIF(v_settings.accent_color, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'accent_color', ''),
    NULLIF(v_platform.default_accent_color, ''),
    '#2f5fde'
  );
  v_welcome_highlight := COALESCE(
    CASE WHEN v_can_customize THEN NULLIF(v_settings.highlight_color, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'highlight_color', ''),
    '#f4b400'
  );

  v_welcome_heading := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.welcome_heading, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'welcome_heading', ''),
    NULLIF(v_platform.default_heading, ''),
    'Welcome to {cafe_name}'
  );
  v_welcome_heading := REPLACE(v_welcome_heading, '{cafe_name}', v_qr.cafe_name);

  v_welcome_subtitle := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.welcome_subtitle, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'welcome_subtitle', ''),
    NULLIF(v_platform.default_subtitle, ''),
    'Freshly Prepared · Crafted For You'
  );

  v_welcome_message := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.welcome_message, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'welcome_message', ''),
    NULLIF(v_platform.default_message, ''),
    'Your table is ready. Explore our menu and order effortlessly from your phone.'
  );
  v_welcome_message := REPLACE(v_welcome_message, '{cafe_name}', v_qr.cafe_name);

  v_welcome_logo := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.welcome_logo_url, '') ELSE NULL END,
    NULLIF(v_qr.logo_url, '')
  );
  v_welcome_bg_img := CASE
    WHEN v_use_cafe_custom THEN NULLIF(v_settings.welcome_background_image_url, '')
    ELSE NULL
  END;
  v_welcome_font := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.font_preference, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'font_preference', ''),
    'display'
  );
  v_welcome_anim := COALESCE(
    CASE WHEN v_use_cafe_custom THEN NULLIF(v_settings.animation_style, '') ELSE NULL END,
    NULLIF(v_qr.franchise_branding ->> 'welcome_animation_style', ''),
    NULLIF(v_platform.default_animation_style, ''),
    'floating_elements'
  );
  IF NOT (v_welcome_anim = ANY(v_permitted_styles)) THEN
    v_welcome_anim := COALESCE(v_permitted_styles[1], 'minimal');
  END IF;

  v_welcome_dur := COALESCE(
    CASE WHEN v_use_cafe_custom THEN v_settings.animation_duration ELSE NULL END,
    (v_qr.franchise_branding ->> 'welcome_duration_seconds')::NUMERIC,
    v_platform.default_duration_seconds,
    2.8
  );
  v_welcome_dur := LEAST(GREATEST(v_welcome_dur, 1.0), v_platform_max_dur);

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
      'rewardsEnabled', v_rewards_enabled,
      'welcome', jsonb_build_object(
        'enabled', v_welcome_enabled,
        'heading', v_welcome_heading,
        'subtitle', v_welcome_subtitle,
        'message', v_welcome_message,
        'logoUrl', v_welcome_logo,
        'backgroundImageUrl', v_welcome_bg_img,
        'primaryColor', v_welcome_primary,
        'secondaryColor', v_welcome_secondary,
        'backgroundColor', v_welcome_bg_color,
        'accentColor', v_welcome_accent,
        'highlightColor', v_welcome_highlight,
        'fontPreference', v_welcome_font,
        'animationStyle', v_welcome_anim,
        'durationSeconds', v_welcome_dur
      )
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

CREATE OR REPLACE FUNCTION public.create_order(
  p_cafe_public_code TEXT,
  p_table_token TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_items JSONB,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_qr RECORD;
  v_clean_phone TEXT;
  v_clean_name TEXT;
  v_recent_count INT;
  v_item JSONB;
  v_menu_row public.menu_items%ROWTYPE;
  v_qty INT;
  v_line_subtotal DECIMAL(10, 2);
  v_total DECIMAL(10, 2) := 0;
  v_order_id UUID;
  v_order_number TEXT;
  v_local_date TEXT;
  v_suffix INT;
  v_attempt INT := 0;
  v_lines JSONB := '[]'::jsonb;
  v_created_at TIMESTAMPTZ := NOW();
BEGIN
  v_clean_name := TRIM(COALESCE(p_customer_name, ''));
  IF LENGTH(v_clean_name) < 2 OR LENGTH(v_clean_name) > 50 OR v_clean_name ~ '<[^>]*>' OR v_clean_name !~ '[A-Za-z]' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Please enter a valid customer name (2-50 characters).');
  END IF;

  v_clean_phone := public.normalize_indian_phone(p_customer_phone);
  IF v_clean_phone IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Please enter a valid 10-digit Indian mobile number.');
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Cart is empty.');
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
    c.franchise_id,
    c.timezone,
    c.status AS cafe_status,
    f.status AS franchise_status
  INTO v_qr
  FROM public.qr_codes q
  JOIN public.cafe_tables t ON t.id = q.table_id
  JOIN public.cafes c ON c.id = q.cafe_id
  JOIN public.franchises f ON f.id = c.franchise_id
  WHERE c.public_code = LOWER(TRIM(COALESCE(p_cafe_public_code, '')))
    AND q.qr_token = TRIM(COALESCE(p_table_token, ''))
  LIMIT 1;

  IF NOT FOUND OR v_qr.franchise_status <> 'ACTIVE' OR v_qr.cafe_status <> 'ACTIVE'
     OR NOT v_qr.table_active OR v_qr.table_archived_at IS NOT NULL
     OR NOT v_qr.qr_active OR v_qr.qr_revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'This table QR code is invalid or has been revoked.');
  END IF;

  IF NOT public.has_cafe_feature(v_qr.cafe_id, 'qr_ordering') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'QR ordering is disabled for this cafe.');
  END IF;

  -- Simple rate limit per table: max 5 orders in 2 minutes
  SELECT COUNT(*) INTO v_recent_count
  FROM public.orders o
  WHERE o.table_id = v_qr.table_id
    AND o.created_at >= (NOW() - INTERVAL '2 minutes');

  IF v_recent_count >= 5 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Too many orders placed from this table. Please wait a moment.');
  END IF;

  -- Validate every item against authoritative DB prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item ->> 'quantity')::INT, 0);
    IF v_qty < 1 OR v_qty > 99 THEN
      RETURN jsonb_build_object('success', FALSE, 'error', 'Item quantity must be between 1 and 99.');
    END IF;

    SELECT * INTO v_menu_row
    FROM public.menu_items mi
    WHERE mi.id = (v_item ->> 'menuItemId')::UUID
      AND mi.cafe_id = v_qr.cafe_id
      AND mi.archived_at IS NULL;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', FALSE, 'error', 'One or more menu items do not belong to this cafe.');
    END IF;

    IF NOT v_menu_row.is_available THEN
      RETURN jsonb_build_object('success', FALSE, 'error', format('"%s" is currently unavailable.', v_menu_row.name));
    END IF;

    v_line_subtotal := ROUND(v_menu_row.price * v_qty, 2);
    v_total := v_total + v_line_subtotal;

    v_lines := v_lines || jsonb_build_object(
      'menu_item_id', v_menu_row.id,
      'item_name', v_menu_row.name,
      'unit_price', v_menu_row.price,
      'quantity', v_qty,
      'subtotal', v_line_subtotal,
      'is_veg', v_menu_row.is_veg
    );
  END LOOP;

  -- Generate cafe-local YYYYMMDD order number with collision retry
  v_local_date := to_char(NOW() AT TIME ZONE COALESCE(v_qr.timezone, 'Asia/Kolkata'), 'YYYYMMDD');

  LOOP
    v_attempt := v_attempt + 1;
    v_suffix := 1000 + floor(random() * 9000)::INT;
    v_order_number := format('SC-%s-%s', v_local_date, v_suffix);

    BEGIN
      INSERT INTO public.orders (
        franchise_id, cafe_id, table_id, qr_code_id, order_number,
        table_number_snapshot, table_name_snapshot,
        customer_name, customer_phone, subtotal, total_amount, status, notes, created_at
      ) VALUES (
        v_qr.franchise_id, v_qr.cafe_id, v_qr.table_id, v_qr.qr_code_id, v_order_number,
        v_qr.table_number, NULLIF(v_qr.table_name, ''),
        v_clean_name, v_clean_phone, v_total, v_total, 'New', p_notes, v_created_at
      )
      RETURNING id INTO v_order_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 5 THEN
        RAISE EXCEPTION 'Could not generate unique order number';
      END IF;
    END;
  END LOOP;

  INSERT INTO public.order_items (
    franchise_id, cafe_id, order_id, menu_item_id, item_name, unit_price, quantity, subtotal, is_veg_snapshot
  )
  SELECT
    v_qr.franchise_id,
    v_qr.cafe_id,
    v_order_id,
    (line ->> 'menu_item_id')::UUID,
    line ->> 'item_name',
    (line ->> 'unit_price')::DECIMAL(10, 2),
    (line ->> 'quantity')::INT,
    (line ->> 'subtotal')::DECIMAL(10, 2),
    (line ->> 'is_veg')::BOOLEAN
  FROM jsonb_array_elements(v_lines) AS line;

  UPDATE public.cafe_tables
  SET status = 'Occupied', updated_at = NOW()
  WHERE id = v_qr.table_id;

  INSERT INTO public.notifications (
    franchise_id, cafe_id, target_role, type, title, message, metadata
  ) VALUES (
    v_qr.franchise_id,
    v_qr.cafe_id,
    'cafe_admin',
    'new_order',
    format('New Order %s', v_order_number),
    format('Table %s — %s (%s)', v_qr.table_number, v_clean_name, v_total),
    jsonb_build_object(
      'order_id', v_order_id,
      'order_number', v_order_number,
      'table_number', v_qr.table_number,
      'total_amount', v_total
    )
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'order', jsonb_build_object(
      'id', v_order_id,
      'orderId', v_order_number,
      'tableNumber', v_qr.table_number,
      'customer', jsonb_build_object('name', v_clean_name, 'phone', v_clean_phone),
      'subtotal', v_total,
      'totalAmount', v_total,
      'status', 'New',
      'createdAt', v_created_at,
      'lines', v_lines
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_orders(
  p_cafe_public_code TEXT,
  p_table_token TEXT,
  p_customer_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cafe_id UUID;
  v_clean_phone TEXT;
  v_orders JSONB;
BEGIN
  v_clean_phone := public.normalize_indian_phone(p_customer_phone);
  IF v_clean_phone IS NULL THEN
    RETURN jsonb_build_object('success', TRUE, 'orders', '[]'::jsonb);
  END IF;

  SELECT c.id INTO v_cafe_id
  FROM public.qr_codes q
  JOIN public.cafes c ON c.id = q.cafe_id
  JOIN public.franchises f ON f.id = c.franchise_id
  WHERE c.public_code = LOWER(TRIM(COALESCE(p_cafe_public_code, '')))
    AND q.qr_token = TRIM(COALESCE(p_table_token, ''))
    AND q.is_active = TRUE AND q.revoked_at IS NULL
    AND c.status = 'ACTIVE' AND f.status = 'ACTIVE'
  LIMIT 1;

  IF v_cafe_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid cafe QR context', 'orders', '[]'::jsonb);
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'orderId', o.order_number,
    'tableNumber', o.table_number_snapshot,
    'customer', jsonb_build_object('name', o.customer_name, 'phone', o.customer_phone),
    'subtotal', o.subtotal,
    'totalAmount', o.total_amount,
    'status', o.status,
    'createdAt', o.created_at,
    'lines', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'item', jsonb_build_object(
          'id', COALESCE(oi.menu_item_id, oi.id),
          'name', oi.item_name,
          'price', oi.unit_price,
          'isVeg', oi.is_veg_snapshot
        ),
        'quantity', oi.quantity,
        'lineTotal', oi.subtotal
      ))
      FROM public.order_items oi WHERE oi.order_id = o.id
    ), '[]'::jsonb)
  ) ORDER BY o.created_at DESC), '[]'::jsonb)
  INTO v_orders
  FROM public.orders o
  WHERE o.cafe_id = v_cafe_id AND o.customer_phone = v_clean_phone;

  RETURN jsonb_build_object('success', TRUE, 'orders', v_orders);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_reward_profile(
  p_cafe_public_code TEXT,
  p_table_token TEXT,
  p_customer_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cafe_id UUID;
  v_clean_phone TEXT;
  v_campaign public.rewards%ROWTYPE;
  v_activities JSONB;
  v_profile public.customer_rewards%ROWTYPE;
  v_requests JSONB;
  v_history JSONB;
BEGIN
  SELECT c.id INTO v_cafe_id
  FROM public.qr_codes q
  JOIN public.cafes c ON c.id = q.cafe_id
  JOIN public.franchises f ON f.id = c.franchise_id
  WHERE c.public_code = LOWER(TRIM(COALESCE(p_cafe_public_code, '')))
    AND q.qr_token = TRIM(COALESCE(p_table_token, ''))
    AND q.is_active = TRUE AND q.revoked_at IS NULL
    AND c.status = 'ACTIVE' AND f.status = 'ACTIVE'
  LIMIT 1;

  IF v_cafe_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid cafe QR context');
  END IF;

  IF NOT public.has_cafe_feature(v_cafe_id, 'rewards') THEN
    RETURN jsonb_build_object('success', FALSE, 'disabled', TRUE, 'error', 'Rewards are not enabled for this cafe.');
  END IF;

  SELECT * INTO v_campaign
  FROM public.rewards r
  WHERE r.cafe_id = v_cafe_id AND r.is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', TRUE, 'campaign', NULL);
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', ra.id,
    'rewardId', ra.reward_id,
    'visitNumber', ra.visit_number,
    'activityType', ra.activity_type,
    'title', ra.title,
    'description', ra.description,
    'externalUrl', ra.external_url,
    'isActive', ra.is_active
  ) ORDER BY ra.visit_number ASC), '[]'::jsonb)
  INTO v_activities
  FROM public.reward_activities ra
  WHERE ra.reward_id = v_campaign.id AND ra.is_active = TRUE;

  v_clean_phone := public.normalize_indian_phone(p_customer_phone);

  IF v_clean_phone IS NOT NULL THEN
    SELECT * INTO v_profile
    FROM public.customer_rewards cr
    WHERE cr.cafe_id = v_cafe_id AND cr.customer_phone = v_clean_phone;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', rvr.id,
      'customerPhone', rvr.customer_phone,
      'customerName', rvr.customer_name,
      'rewardId', rvr.reward_id,
      'orderId', rvr.order_id,
      'visitNumber', rvr.visit_number,
      'cycleNumber', rvr.cycle_number,
      'activityType', rvr.activity_type,
      'requestStatus', rvr.request_status,
      'rejectionReason', rvr.rejection_reason,
      'submittedAt', rvr.submitted_at,
      'verifiedAt', rvr.verified_at,
      'verifiedBy', rvr.verified_by
    ) ORDER BY rvr.submitted_at DESC), '[]'::jsonb)
    INTO v_requests
    FROM public.reward_verification_requests rvr
    WHERE rvr.cafe_id = v_cafe_id AND rvr.customer_phone = v_clean_phone;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', rsh.id,
      'customerPhone', rsh.customer_phone,
      'rewardId', rsh.reward_id,
      'orderId', rsh.order_id,
      'requestId', rsh.request_id,
      'visitNumber', rsh.visit_number,
      'stampNumber', rsh.stamp_number,
      'cycleNumber', rsh.cycle_number,
      'action', rsh.action,
      'approvedBy', rsh.approved_by,
      'createdAt', rsh.created_at
    ) ORDER BY rsh.created_at DESC), '[]'::jsonb)
    INTO v_history
    FROM public.reward_stamp_history rsh
    WHERE rsh.cafe_id = v_cafe_id AND rsh.customer_phone = v_clean_phone;
  ELSE
    v_requests := '[]'::jsonb;
    v_history := '[]'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'campaign', jsonb_build_object(
      'id', v_campaign.id,
      'name', v_campaign.name,
      'description', v_campaign.description,
      'requiredVisits', v_campaign.required_visits,
      'expiryDate', v_campaign.expiry_date,
      'isActive', v_campaign.is_active
    ),
    'activities', v_activities,
    'profile', CASE WHEN v_profile.id IS NOT NULL THEN jsonb_build_object(
      'id', v_profile.id,
      'customerPhone', v_profile.customer_phone,
      'customerName', v_profile.customer_name,
      'rewardId', v_profile.reward_id,
      'currentVisitCount', v_profile.current_visit_count,
      'currentStampCount', v_profile.current_stamp_count,
      'cycleNumber', v_profile.cycle_number,
      'status', v_profile.status
    ) ELSE NULL END,
    'requests', v_requests,
    'stampHistory', v_history
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_reward_claim(
  p_cafe_public_code TEXT,
  p_table_token TEXT,
  p_customer_phone TEXT,
  p_customer_name TEXT,
  p_visit_number INT,
  p_activity_type public.reward_activity_type,
  p_order_number TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cafe RECORD;
  v_clean_phone TEXT;
  v_clean_name TEXT;
  v_campaign public.rewards%ROWTYPE;
  v_profile public.customer_rewards%ROWTYPE;
  v_order_uuid UUID;
  v_req_id UUID;
BEGIN
  v_clean_phone := public.normalize_indian_phone(p_customer_phone);
  IF v_clean_phone IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Please enter a valid 10-digit Indian mobile number.');
  END IF;

  v_clean_name := TRIM(COALESCE(p_customer_name, 'Customer'));
  IF LENGTH(v_clean_name) < 2 THEN
    v_clean_name := 'Customer';
  END IF;

  SELECT c.id AS cafe_id, c.franchise_id, c.status AS cafe_status, f.status AS franchise_status
  INTO v_cafe
  FROM public.qr_codes q
  JOIN public.cafes c ON c.id = q.cafe_id
  JOIN public.franchises f ON f.id = c.franchise_id
  WHERE c.public_code = LOWER(TRIM(COALESCE(p_cafe_public_code, '')))
    AND q.qr_token = TRIM(COALESCE(p_table_token, ''))
    AND q.is_active = TRUE AND q.revoked_at IS NULL
  LIMIT 1;

  IF NOT FOUND OR v_cafe.cafe_status <> 'ACTIVE' OR v_cafe.franchise_status <> 'ACTIVE' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid or inactive cafe QR code.');
  END IF;

  IF NOT public.has_cafe_feature(v_cafe.cafe_id, 'rewards') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Rewards module is disabled for this cafe.');
  END IF;

  SELECT * INTO v_campaign
  FROM public.rewards r
  WHERE r.cafe_id = v_cafe.cafe_id AND r.is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'No active reward campaign found.');
  END IF;

  -- Upsert + lock customer profile for atomic cycle checks
  INSERT INTO public.customer_rewards (
    franchise_id, cafe_id, reward_id, customer_phone, customer_name
  ) VALUES (
    v_cafe.franchise_id, v_cafe.cafe_id, v_campaign.id, v_clean_phone, v_clean_name
  )
  ON CONFLICT (cafe_id, customer_phone) DO UPDATE
  SET customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, 'Customer'), public.customer_rewards.customer_name),
      updated_at = NOW();

  SELECT * INTO v_profile
  FROM public.customer_rewards cr
  WHERE cr.cafe_id = v_cafe.cafe_id AND cr.customer_phone = v_clean_phone
  FOR UPDATE;

  IF v_profile.status = 'UNLOCKED' OR v_profile.current_stamp_count >= v_campaign.required_visits THEN
    RETURN jsonb_build_object('success', FALSE, 'error', format('Cycle %s reward is already unlocked! Please redeem with staff first.', v_profile.cycle_number));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.reward_verification_requests rvr
    WHERE rvr.cafe_id = v_cafe.cafe_id
      AND rvr.reward_id = v_campaign.id
      AND rvr.customer_phone = v_clean_phone
      AND rvr.cycle_number = v_profile.cycle_number
      AND rvr.request_status = 'PENDING'
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'You already have a pending verification request.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.reward_verification_requests rvr
    WHERE rvr.cafe_id = v_cafe.cafe_id
      AND rvr.reward_id = v_campaign.id
      AND rvr.customer_phone = v_clean_phone
      AND rvr.cycle_number = v_profile.cycle_number
      AND rvr.visit_number = p_visit_number
      AND rvr.request_status = 'APPROVED'
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', format('Visit %s stamp has already been awarded in this cycle.', p_visit_number));
  END IF;

  IF p_order_number IS NOT NULL AND TRIM(p_order_number) <> '' THEN
    SELECT o.id INTO v_order_uuid
    FROM public.orders o
    WHERE o.cafe_id = v_cafe.cafe_id AND o.order_number = TRIM(p_order_number)
    LIMIT 1;
  END IF;

  INSERT INTO public.reward_verification_requests (
    franchise_id, cafe_id, reward_id, customer_phone, customer_name,
    order_uuid, order_id, visit_number, cycle_number, activity_type, request_status
  ) VALUES (
    v_cafe.franchise_id, v_cafe.cafe_id, v_campaign.id, v_clean_phone, v_clean_name,
    v_order_uuid, NULLIF(TRIM(COALESCE(p_order_number, '')), ''), p_visit_number, v_profile.cycle_number, p_activity_type, 'PENDING'
  )
  RETURNING id INTO v_req_id;

  INSERT INTO public.notifications (
    franchise_id, cafe_id, target_role, type, title, message, metadata
  ) VALUES (
    v_cafe.franchise_id,
    v_cafe.cafe_id,
    'cafe_admin',
    'reward_request',
    'Reward Claim Submitted',
    format('%s requested Visit %s verification', v_clean_name, p_visit_number),
    jsonb_build_object('request_id', v_req_id, 'visit_number', p_visit_number)
  );

  RETURN jsonb_build_object('success', TRUE, 'requestId', v_req_id);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. ADMIN TRANSACTIONAL RPCs (JWT + MEMBERSHIP + PERMISSION VERIFIED)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_order_status(
  p_order_id UUID,
  p_new_status public.order_status
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Order not found');
  END IF;

  IF NOT (public.has_cafe_permission(v_order.cafe_id, 'orders', v_uid) OR public.is_master_admin(v_uid)) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  UPDATE public.orders
  SET status = p_new_status, updated_at = NOW()
  WHERE id = p_order_id;

  INSERT INTO public.activity_logs (
    actor_user_id, actor_role, franchise_id, cafe_id, action, entity_type, entity_id, details
  ) VALUES (
    v_uid,
    CASE WHEN public.is_master_admin(v_uid) THEN 'master_admin'::public.app_role ELSE 'cafe_admin'::public.app_role END,
    v_order.franchise_id,
    v_order.cafe_id,
    'ORDER_STATUS_UPDATED',
    'orders',
    v_order.id::TEXT,
    jsonb_build_object('order_number', v_order.order_number, 'old_status', v_order.status, 'new_status', p_new_status)
  );

  RETURN jsonb_build_object('success', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_reward_claim(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_req public.reward_verification_requests%ROWTYPE;
  v_campaign public.rewards%ROWTYPE;
  v_profile public.customer_rewards%ROWTYPE;
  v_new_stamps INT;
  v_new_visits INT;
  v_new_status public.customer_reward_status;
  v_action public.reward_action_type;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT email INTO v_email FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_req FROM public.reward_verification_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Reward request not found');
  END IF;

  IF NOT public.has_cafe_permission(v_req.cafe_id, 'rewards', v_uid) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  IF NOT public.has_cafe_feature(v_req.cafe_id, 'rewards') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Rewards module disabled for this cafe');
  END IF;

  IF v_req.request_status = 'APPROVED' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Request has already been approved');
  END IF;

  SELECT * INTO v_campaign FROM public.rewards WHERE id = v_req.reward_id;
  SELECT * INTO v_profile FROM public.customer_rewards
  WHERE cafe_id = v_req.cafe_id AND customer_phone = v_req.customer_phone
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.customer_rewards (
      franchise_id, cafe_id, reward_id, customer_phone, customer_name
    ) VALUES (
      v_req.franchise_id, v_req.cafe_id, v_req.reward_id, v_req.customer_phone, v_req.customer_name
    )
    RETURNING * INTO v_profile;
  END IF;

  v_new_stamps := LEAST(v_profile.current_stamp_count + 1, v_campaign.required_visits);
  v_new_visits := LEAST(GREATEST(v_profile.current_visit_count, v_req.visit_number), v_campaign.required_visits);
  v_new_status := CASE WHEN v_new_stamps >= v_campaign.required_visits THEN 'UNLOCKED'::public.customer_reward_status ELSE 'ACTIVE'::public.customer_reward_status END;
  v_action := CASE WHEN v_new_stamps >= v_campaign.required_visits THEN 'REWARD_UNLOCKED'::public.reward_action_type ELSE 'STAMP_AWARDED'::public.reward_action_type END;

  UPDATE public.reward_verification_requests
  SET request_status = 'APPROVED',
      verified_at = NOW(),
      verified_by_user_id = v_uid,
      verified_by = COALESCE(v_email, 'Admin')
  WHERE id = v_req.id;

  UPDATE public.customer_rewards
  SET current_stamp_count = v_new_stamps,
      current_visit_count = v_new_visits,
      status = v_new_status,
      updated_at = NOW()
  WHERE id = v_profile.id;

  INSERT INTO public.reward_stamp_history (
    franchise_id, cafe_id, reward_id, request_id, customer_phone, order_id,
    visit_number, stamp_number, cycle_number, action, approved_by_user_id, approved_by
  ) VALUES (
    v_req.franchise_id, v_req.cafe_id, v_req.reward_id, v_req.id, v_req.customer_phone, v_req.order_id,
    v_req.visit_number, v_new_stamps, v_req.cycle_number, v_action, v_uid, COALESCE(v_email, 'Admin')
  );

  INSERT INTO public.activity_logs (
    actor_user_id, actor_email, actor_role, franchise_id, cafe_id, action, entity_type, entity_id, details
  ) VALUES (
    v_uid, v_email, 'cafe_admin', v_req.franchise_id, v_req.cafe_id,
    'REWARD_CLAIM_APPROVED', 'reward_verification_requests', v_req.id::TEXT,
    jsonb_build_object('customer_phone', v_req.customer_phone, 'stamp_number', v_new_stamps, 'cycle_number', v_req.cycle_number)
  );

  RETURN jsonb_build_object('success', TRUE, 'stampCount', v_new_stamps, 'status', v_new_status);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_reward_claim(p_request_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_req public.reward_verification_requests%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT email INTO v_email FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_req FROM public.reward_verification_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Reward request not found');
  END IF;

  IF NOT public.has_cafe_permission(v_req.cafe_id, 'rewards', v_uid) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  UPDATE public.reward_verification_requests
  SET request_status = 'REJECTED',
      rejection_reason = NULLIF(TRIM(COALESCE(p_reason, '')), ''),
      verified_at = NOW(),
      verified_by_user_id = v_uid,
      verified_by = COALESCE(v_email, 'Admin')
  WHERE id = v_req.id;

  RETURN jsonb_build_object('success', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_customer_reward(p_customer_reward_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_profile public.customer_rewards%ROWTYPE;
  v_next_cycle INT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT email INTO v_email FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_profile FROM public.customer_rewards WHERE id = p_customer_reward_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Customer reward profile not found');
  END IF;

  IF NOT public.has_cafe_permission(v_profile.cafe_id, 'rewards', v_uid) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  IF v_profile.status <> 'UNLOCKED' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Customer has not unlocked the reward yet');
  END IF;

  INSERT INTO public.reward_redemptions (
    franchise_id, cafe_id, reward_id, customer_phone, cycle_number, redeemed_by_user_id, redeemed_by
  ) VALUES (
    v_profile.franchise_id, v_profile.cafe_id, v_profile.reward_id, v_profile.customer_phone,
    v_profile.cycle_number, v_uid, COALESCE(v_email, 'Admin')
  );

  INSERT INTO public.reward_stamp_history (
    franchise_id, cafe_id, reward_id, customer_phone, visit_number, stamp_number,
    cycle_number, action, approved_by_user_id, approved_by
  ) VALUES (
    v_profile.franchise_id, v_profile.cafe_id, v_profile.reward_id, v_profile.customer_phone,
    v_profile.current_visit_count, v_profile.current_stamp_count, v_profile.cycle_number,
    'REWARD_REDEEMED', v_uid, COALESCE(v_email, 'Admin')
  );

  v_next_cycle := v_profile.cycle_number + 1;

  UPDATE public.customer_rewards
  SET current_visit_count = 0,
      current_stamp_count = 0,
      cycle_number = v_next_cycle,
      status = 'ACTIVE',
      updated_at = NOW()
  WHERE id = v_profile.id;

  RETURN jsonb_build_object('success', TRUE, 'nextCycle', v_next_cycle);
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. DYNAMIC TABLE & QR CODE MANAGEMENT RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_cafe_table(
  p_cafe_id UUID,
  p_table_number INT,
  p_table_name TEXT DEFAULT '',
  p_capacity INT DEFAULT 4
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cafe public.cafes%ROWTYPE;
  v_table_id UUID;
  v_qr_token TEXT;
  v_qr_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT * INTO v_cafe FROM public.cafes WHERE id = p_cafe_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Cafe not found');
  END IF;

  IF NOT (
    public.has_cafe_permission(p_cafe_id, 'tables', v_uid)
    OR public.is_franchise_admin(v_cafe.franchise_id, v_uid)
    OR public.is_master_admin(v_uid)
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  INSERT INTO public.cafe_tables (
    franchise_id, cafe_id, table_number, table_name, capacity
  ) VALUES (
    v_cafe.franchise_id, v_cafe.id, p_table_number, TRIM(COALESCE(p_table_name, '')), p_capacity
  )
  RETURNING id INTO v_table_id;

  INSERT INTO public.qr_codes (
    franchise_id, cafe_id, table_id, created_by
  ) VALUES (
    v_cafe.franchise_id, v_cafe.id, v_table_id, v_uid
  )
  RETURNING id, qr_token INTO v_qr_id, v_qr_token;

  RETURN jsonb_build_object(
    'success', TRUE,
    'tableId', v_table_id,
    'qrId', v_qr_id,
    'qrToken', v_qr_token
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', FALSE, 'error', format('Table %s already exists in this cafe.', p_table_number));
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_table_qr(p_table_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_table public.cafe_tables%ROWTYPE;
  v_next_ver INT;
  v_new_qr_id UUID;
  v_new_token TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT * INTO v_table FROM public.cafe_tables WHERE id = p_table_id FOR UPDATE;
  IF NOT FOUND OR v_table.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Active table not found');
  END IF;

  IF NOT (
    public.has_cafe_permission(v_table.cafe_id, 'qr', v_uid)
    OR public.is_franchise_admin(v_table.franchise_id, v_uid)
    OR public.is_master_admin(v_uid)
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  SELECT COALESCE(MAX(version), 0) + 1 INTO v_next_ver
  FROM public.qr_codes WHERE table_id = v_table.id;

  UPDATE public.qr_codes
  SET is_active = FALSE, revoked_at = NOW(), revoked_by = v_uid
  WHERE table_id = v_table.id AND is_active = TRUE AND revoked_at IS NULL;

  INSERT INTO public.qr_codes (
    franchise_id, cafe_id, table_id, version, created_by
  ) VALUES (
    v_table.franchise_id, v_table.cafe_id, v_table.id, v_next_ver, v_uid
  )
  RETURNING id, qr_token INTO v_new_qr_id, v_new_token;

  INSERT INTO public.activity_logs (
    actor_user_id, actor_role, franchise_id, cafe_id, action, entity_type, entity_id, details
  ) VALUES (
    v_uid, 'cafe_admin', v_table.franchise_id, v_table.cafe_id,
    'QR_REGENERATED', 'cafe_tables', v_table.id::TEXT,
    jsonb_build_object('table_number', v_table.table_number, 'new_version', v_next_ver)
  );

  RETURN jsonb_build_object('success', TRUE, 'qrId', v_new_qr_id, 'qrToken', v_new_token, 'version', v_next_ver);
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_table_qr(p_qr_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_qr public.qr_codes%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT * INTO v_qr FROM public.qr_codes WHERE id = p_qr_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'QR code not found');
  END IF;

  IF NOT (
    public.has_cafe_permission(v_qr.cafe_id, 'qr', v_uid)
    OR public.is_franchise_admin(v_qr.franchise_id, v_uid)
    OR public.is_master_admin(v_uid)
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  UPDATE public.qr_codes
  SET is_active = FALSE, revoked_at = COALESCE(revoked_at, NOW()), revoked_by = COALESCE(revoked_by, v_uid)
  WHERE id = v_qr.id;

  RETURN jsonb_build_object('success', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_cafe_table(p_table_id UUID, p_force BOOLEAN DEFAULT FALSE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_table public.cafe_tables%ROWTYPE;
  v_active_orders INT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized');
  END IF;

  SELECT * INTO v_table FROM public.cafe_tables WHERE id = p_table_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Table not found');
  END IF;

  IF NOT (
    public.has_cafe_permission(v_table.cafe_id, 'tables', v_uid)
    OR public.is_franchise_admin(v_table.franchise_id, v_uid)
    OR public.is_master_admin(v_uid)
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Permission denied');
  END IF;

  SELECT COUNT(*) INTO v_active_orders
  FROM public.orders o
  WHERE o.table_id = v_table.id
    AND o.status IN ('New', 'Accepted', 'Preparing', 'Ready');

  IF v_active_orders > 0 AND NOT p_force THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'requiresConfirmation', TRUE,
      'activeOrderCount', v_active_orders,
      'error', format('Table %s has %s active order(s). Confirm archive anyway?', v_table.table_number, v_active_orders)
    );
  END IF;

  UPDATE public.cafe_tables
  SET is_active = FALSE, status = 'Inactive', archived_at = NOW(), updated_at = NOW()
  WHERE id = v_table.id;

  UPDATE public.qr_codes
  SET is_active = FALSE, revoked_at = COALESCE(revoked_at, NOW()), revoked_by = COALESCE(revoked_by, v_uid)
  WHERE table_id = v_table.id AND is_active = TRUE;

  RETURN jsonb_build_object('success', TRUE, 'activeOrderCount', v_active_orders);
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. MASTER & FRANCHISE ANALYTICS RPCs (AGGREGATED, NON-PII)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_master_dashboard_analytics()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_summary JSONB;
  v_by_franchise JSONB;
BEGIN
  IF NOT public.is_master_admin(v_uid) THEN
    RAISE EXCEPTION 'Permission denied: master_admin required';
  END IF;

  SELECT jsonb_build_object(
    'totalFranchises', (SELECT COUNT(*) FROM public.franchises WHERE status <> 'ARCHIVED'),
    'activeFranchises', (SELECT COUNT(*) FROM public.franchises WHERE status = 'ACTIVE'),
    'suspendedFranchises', (SELECT COUNT(*) FROM public.franchises WHERE status = 'SUSPENDED'),
    'totalCafes', (SELECT COUNT(*) FROM public.cafes WHERE status <> 'ARCHIVED'),
    'activeCafes', (SELECT COUNT(*) FROM public.cafes WHERE status = 'ACTIVE'),
    'totalAdmins', (
      (SELECT COUNT(DISTINCT user_id) FROM public.franchise_members WHERE is_active = TRUE) +
      (SELECT COUNT(DISTINCT user_id) FROM public.cafe_members WHERE is_active = TRUE AND role = 'cafe_admin')
    ),
    'totalOrders', (SELECT COUNT(*) FROM public.orders),
    'overallSales', (SELECT COALESCE(SUM(total_amount), 0) FROM public.orders WHERE status <> 'Cancelled')
  ) INTO v_summary;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'franchiseId', f.id,
    'name', f.name,
    'franchiseCode', f.franchise_code,
    'status', f.status,
    'modelName', m.name,
    'cafeCount', (SELECT COUNT(*) FROM public.cafes c WHERE c.franchise_id = f.id AND c.status <> 'ARCHIVED'),
    'orderCount', (SELECT COUNT(*) FROM public.orders o WHERE o.franchise_id = f.id),
    'totalSales', (SELECT COALESCE(SUM(o.total_amount), 0) FROM public.orders o WHERE o.franchise_id = f.id AND o.status <> 'Cancelled')
  ) ORDER BY f.created_at DESC), '[]'::jsonb)
  INTO v_by_franchise
  FROM public.franchises f
  JOIN public.franchise_models m ON m.id = f.model_id
  WHERE f.status <> 'ARCHIVED';

  RETURN jsonb_build_object('summary', v_summary, 'franchises', v_by_franchise);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_franchise_dashboard_analytics(
  p_franchise_id UUID,
  p_days INT DEFAULT 30
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_summary JSONB;
  v_by_cafe JSONB;
  v_popular_items JSONB;
BEGIN
  IF NOT (public.is_master_admin(v_uid) OR public.is_franchise_admin(p_franchise_id, v_uid)) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT jsonb_build_object(
    'totalCafes', (SELECT COUNT(*) FROM public.cafes c WHERE c.franchise_id = p_franchise_id AND c.status <> 'ARCHIVED'),
    'activeCafes', (SELECT COUNT(*) FROM public.cafes c WHERE c.franchise_id = p_franchise_id AND c.status = 'ACTIVE'),
    'totalOrders', (SELECT COUNT(*) FROM public.orders o WHERE o.franchise_id = p_franchise_id),
    'dailySales', (
      SELECT COALESCE(SUM(o.total_amount), 0) FROM public.orders o
      WHERE o.franchise_id = p_franchise_id
        AND o.status <> 'Cancelled'
        AND o.created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
    ),
    'monthlySales', (
      SELECT COALESCE(SUM(o.total_amount), 0) FROM public.orders o
      WHERE o.franchise_id = p_franchise_id
        AND o.status <> 'Cancelled'
        AND o.created_at >= (NOW() - make_interval(days => GREATEST(1, p_days)))
    )
  ) INTO v_summary;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'cafeId', c.id,
    'name', c.name,
    'cafeCode', c.cafe_code,
    'status', c.status,
    'totalOrders', (SELECT COUNT(*) FROM public.orders o WHERE o.cafe_id = c.id),
    'activeOrders', (SELECT COUNT(*) FROM public.orders o WHERE o.cafe_id = c.id AND o.status IN ('New', 'Accepted', 'Preparing', 'Ready')),
    'totalSales', (SELECT COALESCE(SUM(o.total_amount), 0) FROM public.orders o WHERE o.cafe_id = c.id AND o.status <> 'Cancelled')
  ) ORDER BY c.created_at DESC), '[]'::jsonb)
  INTO v_by_cafe
  FROM public.cafes c
  WHERE c.franchise_id = p_franchise_id AND c.status <> 'ARCHIVED';

  SELECT COALESCE(jsonb_agg(item_row), '[]'::jsonb)
  INTO v_popular_items
  FROM (
    SELECT jsonb_build_object(
      'itemName', oi.item_name,
      'totalQuantity', SUM(oi.quantity),
      'totalRevenue', SUM(oi.subtotal)
    ) AS item_row
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.franchise_id = p_franchise_id AND o.status <> 'Cancelled'
    GROUP BY oi.item_name
    ORDER BY SUM(oi.quantity) DESC
    LIMIT 10
  ) top10;

  RETURN jsonb_build_object(
    'summary', v_summary,
    'cafes', v_by_cafe,
    'popularItems', v_popular_items
  );
END;
$$;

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
  v_secondary TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'secondary_color'), ''), '#1b2b57');
  v_bg TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'background_color'), ''), '#0b132b');
  v_accent TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'accent_color'), ''), '#2f5fde');
  v_highlight TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'highlight_color'), ''), '#f4b400');
  v_paper TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'paper_color'), ''), '#f5f6fa');
  v_tagline TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'tagline'), ''), 'Scan · Order · Enjoy');
  v_welcome_enabled BOOLEAN := COALESCE((p_branding_config ->> 'welcome_enabled')::BOOLEAN, TRUE);
  v_allow_cafe_custom BOOLEAN := COALESCE((p_branding_config ->> 'allow_cafe_welcome_customization')::BOOLEAN, TRUE);
  v_welcome_heading TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'welcome_heading'), ''), 'Welcome to {cafe_name}');
  v_welcome_subtitle TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'welcome_subtitle'), ''), 'Freshly Prepared · Crafted For You');
  v_welcome_message TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'welcome_message'), ''), 'Your table is ready. Explore our menu and order effortlessly from your phone.');
  v_font_pref TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'font_preference'), ''), 'display');
  v_anim_style TEXT := COALESCE(NULLIF(TRIM(p_branding_config ->> 'welcome_animation_style'), ''), 'floating_elements');
  v_duration NUMERIC := LEAST(GREATEST(COALESCE((p_branding_config ->> 'welcome_duration_seconds')::NUMERIC, 2.8), 1.0), 8.0);
  v_allowed_styles JSONB := CASE
    WHEN jsonb_typeof(p_branding_config -> 'allowed_animation_styles') = 'array'
      THEN p_branding_config -> 'allowed_animation_styles'
    ELSE '["elegant_fade","smooth_zoom","floating_elements","gradient_motion","premium_luxury","minimal"]'::jsonb
  END;
BEGIN
  IF NOT (public.is_master_admin(v_uid) OR public.is_franchise_admin(p_franchise_id, v_uid)) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  v_clean := jsonb_build_object(
    'primary_color', v_primary,
    'secondary_color', v_secondary,
    'background_color', v_bg,
    'accent_color', v_accent,
    'highlight_color', v_highlight,
    'paper_color', v_paper,
    'tagline', v_tagline,
    'welcome_enabled', v_welcome_enabled,
    'allow_cafe_welcome_customization', v_allow_cafe_custom,
    'allowed_animation_styles', v_allowed_styles,
    'welcome_heading', v_welcome_heading,
    'welcome_subtitle', v_welcome_subtitle,
    'welcome_message', v_welcome_message,
    'font_preference', v_font_pref,
    'welcome_animation_style', v_anim_style,
    'welcome_duration_seconds', v_duration
  );

  UPDATE public.franchises
  SET branding_config = v_clean,
      logo_url = CASE WHEN p_logo_url IS NOT NULL THEN NULLIF(TRIM(p_logo_url), '') ELSE logo_url END,
      updated_at = NOW()
  WHERE id = p_franchise_id;

  IF p_apply_to_cafes THEN
    UPDATE public.cafe_settings
    SET primary_color = v_primary,
        secondary_color = v_secondary,
        background_color = v_bg,
        accent_color = v_accent,
        highlight_color = v_highlight,
        tagline = v_tagline,
        welcome_enabled = v_welcome_enabled,
        welcome_custom_override = FALSE,
        welcome_heading = v_welcome_heading,
        welcome_subtitle = v_welcome_subtitle,
        welcome_message = v_welcome_message,
        font_preference = v_font_pref,
        animation_style = v_anim_style,
        animation_duration = v_duration,
        qr_card_config = COALESCE(qr_card_config, '{}'::jsonb) || jsonb_build_object('paper_color', v_paper),
        updated_at = NOW()
    WHERE franchise_id = p_franchise_id;
  END IF;

  RETURN jsonb_build_object('success', TRUE, 'branding_config', v_clean);
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_cafe_welcome_defaults(p_cafe_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cafe public.cafes%ROWTYPE;
  v_franchise_branding JSONB := '{}'::jsonb;
  v_platform public.platform_welcome_settings%ROWTYPE;
BEGIN
  SELECT * INTO v_cafe FROM public.cafes WHERE id = p_cafe_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Cafe not found');
  END IF;

  IF NOT (
    public.is_master_admin(v_uid)
    OR public.is_franchise_admin(v_cafe.franchise_id, v_uid)
    OR public.has_cafe_permission(p_cafe_id, 'settings', v_uid)
  ) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT COALESCE(f.branding_config, '{}'::jsonb)
  INTO v_franchise_branding
  FROM public.franchises f
  WHERE f.id = v_cafe.franchise_id;

  SELECT * INTO v_platform FROM public.platform_welcome_settings WHERE id = TRUE;

  UPDATE public.cafe_settings
  SET welcome_enabled = COALESCE((v_franchise_branding ->> 'welcome_enabled')::BOOLEAN, v_platform.welcome_enabled, TRUE),
      welcome_custom_override = FALSE,
      welcome_heading = COALESCE(NULLIF(v_franchise_branding ->> 'welcome_heading', ''), v_platform.default_heading, 'Welcome to {cafe_name}'),
      welcome_subtitle = COALESCE(NULLIF(v_franchise_branding ->> 'welcome_subtitle', ''), v_platform.default_subtitle, 'Freshly Prepared · Crafted For You'),
      welcome_message = COALESCE(NULLIF(v_franchise_branding ->> 'welcome_message', ''), v_platform.default_message, 'Your table is ready. Explore our menu and order effortlessly from your phone.'),
      welcome_logo_url = NULL,
      welcome_background_image_url = NULL,
      primary_color = COALESCE(NULLIF(v_franchise_branding ->> 'primary_color', ''), v_platform.default_primary_color, '#132043'),
      secondary_color = COALESCE(NULLIF(v_franchise_branding ->> 'secondary_color', ''), v_platform.default_secondary_color, '#1b2b57'),
      background_color = COALESCE(NULLIF(v_franchise_branding ->> 'background_color', ''), v_platform.default_background_color, '#0b132b'),
      accent_color = COALESCE(NULLIF(v_franchise_branding ->> 'accent_color', ''), v_platform.default_accent_color, '#2f5fde'),
      highlight_color = COALESCE(NULLIF(v_franchise_branding ->> 'highlight_color', ''), '#f4b400'),
      font_preference = COALESCE(NULLIF(v_franchise_branding ->> 'font_preference', ''), 'display'),
      animation_style = COALESCE(NULLIF(v_franchise_branding ->> 'welcome_animation_style', ''), v_platform.default_animation_style, 'floating_elements'),
      animation_duration = LEAST(GREATEST(COALESCE((v_franchise_branding ->> 'welcome_duration_seconds')::NUMERIC, v_platform.default_duration_seconds, 2.8), 1.0), 8.0),
      updated_at = NOW()
  WHERE cafe_id = p_cafe_id;

  RETURN jsonb_build_object('success', TRUE);
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. EXPLICIT EXECUTE GRANTS
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.normalize_indian_phone(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_user(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_master_admin(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_franchise_admin(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_cafe_admin(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_cafe_member(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_cafe_permission(UUID, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_franchise_feature(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_cafe_feature(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_auth_context() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.resolve_qr_menu_context(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_customer_orders(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_customer_reward_profile(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_reward_claim(TEXT, TEXT, TEXT, TEXT, INT, public.reward_activity_type, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_order_status(UUID, public.order_status) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_reward_claim(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reject_reward_claim(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_customer_reward(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_cafe_table(UUID, INT, TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.regenerate_table_qr(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.revoke_table_qr(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.archive_cafe_table(UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_master_dashboard_analytics() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_franchise_dashboard_analytics(UUID, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_franchise_branding(UUID, JSONB, TEXT, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.restore_cafe_welcome_defaults(UUID) FROM PUBLIC;

-- Customer public QR RPCs
GRANT EXECUTE ON FUNCTION public.resolve_qr_menu_context(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_orders(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_reward_profile(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_reward_claim(TEXT, TEXT, TEXT, TEXT, INT, public.reward_activity_type, TEXT) TO anon, authenticated;

-- Authenticated admin/helper RPCs
GRANT EXECUTE ON FUNCTION public.is_active_user(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_master_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_franchise_admin(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_cafe_admin(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_cafe_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_cafe_permission(UUID, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_franchise_feature(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_cafe_feature(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_auth_context() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_order_status(UUID, public.order_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_reward_claim(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_reward_claim(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_customer_reward(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_cafe_table(UUID, INT, TEXT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_table_qr(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_table_qr(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_cafe_table(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_master_dashboard_analytics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_franchise_dashboard_analytics(UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_franchise_branding(UUID, JSONB, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_cafe_welcome_defaults(UUID) TO authenticated;

-- Verification Query (Read-Only):
-- SELECT routine_name, security_type FROM information_schema.routines
-- WHERE routine_schema = 'public' ORDER BY routine_name;
-- Expected: All RPCs & helpers listed with security_type = 'DEFINER' (except normalize_indian_phone).
