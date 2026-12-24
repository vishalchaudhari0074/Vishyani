  -- ============================================================================
  -- 25_welcome_screen_config.sql
  -- ============================================================================
  -- Purpose:
  --   Adds Dynamic Cafe-Branded Animated Welcome Screen configuration & 3-tier
  --   governance hierarchy (Master Admin -> Franchise Admin -> Cafe Admin):
  --     1. Creates public.platform_welcome_settings (Master global controls & defaults)
  --     2. Adds welcome_screen to feature_modules & plan_features
  --     3. Adds welcome customization columns on public.cafe_settings
  --     4. Enables RLS + grants authenticated & service_role privileges (anon revoked)
  --     5. Updates tg_create_default_cafe_settings(), get_my_auth_context(),
  --        resolve_qr_menu_context(), update_franchise_branding(), and adds
  --        restore_cafe_welcome_defaults().
  --
  -- Idempotency:
  --   Safe to execute repeatedly.
  -- ============================================================================

  -- 1. Platform-level welcome governance & defaults (Master Admin)
  CREATE TABLE IF NOT EXISTS public.platform_welcome_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
    welcome_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    allow_cafe_customization BOOLEAN NOT NULL DEFAULT TRUE,
    allowed_animation_styles TEXT[] NOT NULL DEFAULT ARRAY[
      'elegant_fade',
      'smooth_zoom',
      'floating_elements',
      'gradient_motion',
      'premium_luxury',
      'minimal'
    ]::TEXT[],
    max_duration_seconds NUMERIC(3,1) NOT NULL DEFAULT 6.0 CHECK (max_duration_seconds >= 1.5 AND max_duration_seconds <= 8.0),
    default_heading TEXT NOT NULL DEFAULT 'Welcome to {cafe_name}',
    default_subtitle TEXT NOT NULL DEFAULT 'Freshly Prepared · Crafted For You',
    default_message TEXT NOT NULL DEFAULT 'Your table is ready. Explore our menu and order effortlessly from your phone.',
    default_animation_style TEXT NOT NULL DEFAULT 'floating_elements',
    default_duration_seconds NUMERIC(3,1) NOT NULL DEFAULT 2.8 CHECK (default_duration_seconds >= 1.0 AND default_duration_seconds <= 8.0),
    default_primary_color TEXT NOT NULL DEFAULT '#132043',
    default_secondary_color TEXT NOT NULL DEFAULT '#1b2b57',
    default_background_color TEXT NOT NULL DEFAULT '#0b132b',
    default_accent_color TEXT NOT NULL DEFAULT '#2f5fde',
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  INSERT INTO public.platform_welcome_settings (id)
  VALUES (TRUE)
  ON CONFLICT (id) DO NOTHING;

  ALTER TABLE public.platform_welcome_settings ENABLE ROW LEVEL SECURITY;

  REVOKE ALL ON TABLE public.platform_welcome_settings FROM anon;
  GRANT SELECT, INSERT, UPDATE ON TABLE public.platform_welcome_settings TO authenticated;
  GRANT ALL ON TABLE public.platform_welcome_settings TO service_role;

  DROP POLICY IF EXISTS platform_welcome_select ON public.platform_welcome_settings;
  CREATE POLICY platform_welcome_select ON public.platform_welcome_settings
    FOR SELECT TO authenticated
    USING (public.is_active_user());

  DROP POLICY IF EXISTS platform_welcome_master_write ON public.platform_welcome_settings;
  CREATE POLICY platform_welcome_master_write ON public.platform_welcome_settings
    FOR ALL TO authenticated
    USING (public.is_master_admin())
    WITH CHECK (public.is_master_admin());

  -- 2. Add welcome_screen feature module & enable on default plans
  INSERT INTO public.feature_modules (module_key, name, description, category, is_globally_enabled, sort_order)
  VALUES (
    'welcome_screen',
    'Animated QR Welcome Screen',
    'Custom branded animated welcome experience after QR scan',
    'branding',
    TRUE,
    11
  )
  ON CONFLICT (module_key) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      category = EXCLUDED.category,
      sort_order = EXCLUDED.sort_order;

  INSERT INTO public.plan_features (model_id, module_key, is_enabled)
  SELECT fm.id, 'welcome_screen', TRUE
  FROM public.franchise_models fm
  ON CONFLICT (model_id, module_key) DO NOTHING;

  -- 3. Add welcome customization columns to public.cafe_settings
  ALTER TABLE public.cafe_settings
    ADD COLUMN IF NOT EXISTS secondary_color TEXT NOT NULL DEFAULT '#1b2b57',
    ADD COLUMN IF NOT EXISTS background_color TEXT NOT NULL DEFAULT '#0b132b',
    ADD COLUMN IF NOT EXISTS welcome_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS welcome_custom_override BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS welcome_heading TEXT NOT NULL DEFAULT 'Welcome to {cafe_name}',
    ADD COLUMN IF NOT EXISTS welcome_subtitle TEXT NOT NULL DEFAULT 'Freshly Prepared · Crafted For You',
    ADD COLUMN IF NOT EXISTS welcome_message TEXT NOT NULL DEFAULT 'Your table is ready. Explore our menu and order effortlessly from your phone.',
    ADD COLUMN IF NOT EXISTS welcome_logo_url TEXT,
    ADD COLUMN IF NOT EXISTS welcome_background_image_url TEXT,
    ADD COLUMN IF NOT EXISTS font_preference TEXT NOT NULL DEFAULT 'display',
    ADD COLUMN IF NOT EXISTS animation_style TEXT NOT NULL DEFAULT 'floating_elements',
    ADD COLUMN IF NOT EXISTS animation_duration NUMERIC(3,1) NOT NULL DEFAULT 2.8;

  -- 4. Update cafe creation trigger to inherit franchise theme & welcome defaults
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

  -- 5. Update get_my_auth_context() with full branding & welcome hierarchy context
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

  -- 6. Update resolve_qr_menu_context() to return resolved per-cafe welcome experience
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
        'primaryColor', v_welcome_primary,
        'accentColor', v_welcome_accent,
        'highlightColor', v_welcome_highlight,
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

  -- 7. Update update_franchise_branding() + add restore_cafe_welcome_defaults()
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

  REVOKE ALL ON FUNCTION public.update_franchise_branding(UUID, JSONB, TEXT, BOOLEAN) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.update_franchise_branding(UUID, JSONB, TEXT, BOOLEAN) TO authenticated;
  REVOKE ALL ON FUNCTION public.restore_cafe_welcome_defaults(UUID) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.restore_cafe_welcome_defaults(UUID) TO authenticated;
