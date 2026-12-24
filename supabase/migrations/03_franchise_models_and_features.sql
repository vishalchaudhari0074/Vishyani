-- ============================================================================
-- 03_franchise_models_and_features.sql
-- ============================================================================
-- Purpose:
--   Defines configurable Franchise Models (Basic, Standard, Premium,
--   Enterprise, Custom), global Feature Modules catalog, and Plan Features
--   mapping models to module flags and numeric resource limits.
--
-- Dependencies:
--   01_extensions_and_enums.sql, 02_profiles_and_user_roles.sql.
--   (Ordered before 04_franchises.sql so franchises.model_id FK resolves cleanly.)
--
-- Execution Order:
--   Step 3 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.franchise_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  max_cafes INT NOT NULL DEFAULT 1,
  max_tables_per_cafe INT NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT franchise_models_code_format CHECK (code ~ '^[a-z0-9_]{2,40}$'),
  CONSTRAINT franchise_models_max_cafes_positive CHECK (max_cafes >= 1),
  CONSTRAINT franchise_models_max_tables_positive CHECK (max_tables_per_cafe >= 1)
);

CREATE TABLE IF NOT EXISTS public.feature_modules (
  module_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  is_globally_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT feature_modules_key_format CHECK (module_key ~ '^[a-z0-9_]{2,60}$')
);

CREATE TABLE IF NOT EXISTS public.plan_features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID NOT NULL REFERENCES public.franchise_models(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL REFERENCES public.feature_modules(module_key) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  config_limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT plan_features_model_module_key UNIQUE (model_id, module_key)
);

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

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('franchise_models', 'feature_modules', 'plan_features', 'platform_welcome_settings');
-- Expected: 3 rows.
