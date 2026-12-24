-- ============================================================================
-- 06_cafe_settings.sql
-- ============================================================================
-- Purpose:
--   Stores persisted branding, theme colors, QR card styling, currency, and
--   operational preferences for each individual cafe (1:1 with cafes).
--
-- Dependencies:
--   05_cafes_and_cafe_members.sql.
--
-- Execution Order:
--   Step 6 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cafe_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  franchise_id UUID NOT NULL,
  cafe_id UUID NOT NULL UNIQUE,
  tagline TEXT NOT NULL DEFAULT 'Scan · Order · Enjoy',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  primary_color TEXT NOT NULL DEFAULT '#132043',
  secondary_color TEXT NOT NULL DEFAULT '#1b2b57',
  background_color TEXT NOT NULL DEFAULT '#0b132b',
  accent_color TEXT NOT NULL DEFAULT '#2f5fde',
  highlight_color TEXT NOT NULL DEFAULT '#f4b400',
  welcome_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  welcome_custom_override BOOLEAN NOT NULL DEFAULT FALSE,
  welcome_heading TEXT NOT NULL DEFAULT 'Welcome to {cafe_name}',
  welcome_subtitle TEXT NOT NULL DEFAULT 'Freshly Prepared · Crafted For You',
  welcome_message TEXT NOT NULL DEFAULT 'Your table is ready. Explore our menu and order effortlessly from your phone.',
  welcome_logo_url TEXT,
  welcome_background_image_url TEXT,
  font_preference TEXT NOT NULL DEFAULT 'display',
  animation_style TEXT NOT NULL DEFAULT 'floating_elements',
  animation_duration NUMERIC(3,1) NOT NULL DEFAULT 2.8 CHECK (animation_duration >= 1.0 AND animation_duration <= 8.0),
  qr_headline TEXT NOT NULL DEFAULT 'ORDER FROM YOUR TABLE',
  qr_subheadline TEXT NOT NULL DEFAULT 'GOOD FOOD · GREAT VIBES',
  qr_footer_text TEXT NOT NULL DEFAULT 'Scan to Order',
  qr_card_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  customer_settings JSONB NOT NULL DEFAULT '{
    "show_veg_filter": true,
    "allow_whatsapp_dispatch": true,
    "require_customer_phone": true
  }'::jsonb,
  sound_alarm_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cafe_settings_cafe_fk FOREIGN KEY (franchise_id, cafe_id)
    REFERENCES public.cafes(franchise_id, id) ON DELETE CASCADE
);

-- Verification Query (Read-Only):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name = 'cafe_settings';
-- Expected: 1 row.
