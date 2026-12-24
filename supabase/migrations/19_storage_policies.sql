-- ============================================================================
-- 19_storage_policies.sql
-- ============================================================================
-- Purpose:
--   Creates the 'cafe-assets' Supabase Storage bucket for franchise logos,
--   cafe logos, and menu item images, enforcing tenant-isolated upload/update/
--   delete permissions based on path prefix:
--     franchises/<franchise_id>/...
--     cafes/<franchise_id>/<cafe_id>/...
--
-- Dependencies:
--   Migrations 01 through 18, Supabase Storage schema (storage.buckets, storage.objects).
--
-- Execution Order:
--   Step 19 of 22.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'cafe-assets',
  'cafe-assets',
  TRUE,
  5242880, -- 5 MB max file size
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access for menu images & cafe logos
DROP POLICY IF EXISTS cafe_assets_public_read ON storage.objects;
CREATE POLICY cafe_assets_public_read ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'cafe-assets');

-- Tenant-scoped upload/update/delete
DROP POLICY IF EXISTS cafe_assets_authenticated_write ON storage.objects;
CREATE POLICY cafe_assets_authenticated_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'cafe-assets'
    AND (
      public.is_master_admin()
      OR (
        (storage.foldername(name))[1] = 'franchises'
        AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
        AND public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
      )
      OR (
        (storage.foldername(name))[1] = 'cafes'
        AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
        AND (storage.foldername(name))[3] ~ '^[0-9a-f-]{36}$'
        AND (
          public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'menu')
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'settings')
        )
      )
    )
  );

DROP POLICY IF EXISTS cafe_assets_authenticated_update ON storage.objects;
CREATE POLICY cafe_assets_authenticated_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'cafe-assets'
    AND (
      public.is_master_admin()
      OR (
        (storage.foldername(name))[1] = 'franchises'
        AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
        AND public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
      )
      OR (
        (storage.foldername(name))[1] = 'cafes'
        AND (storage.foldername(name))[3] ~ '^[0-9a-f-]{36}$'
        AND (
          public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'menu')
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'settings')
        )
      )
    )
  );

DROP POLICY IF EXISTS cafe_assets_authenticated_delete ON storage.objects;
CREATE POLICY cafe_assets_authenticated_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'cafe-assets'
    AND (
      public.is_master_admin()
      OR (
        (storage.foldername(name))[1] = 'franchises'
        AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
        AND public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
      )
      OR (
        (storage.foldername(name))[1] = 'cafes'
        AND (storage.foldername(name))[3] ~ '^[0-9a-f-]{36}$'
        AND (
          public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'menu')
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'settings')
        )
      )
    )
  );

-- Verification Query (Read-Only):
-- SELECT id, name, public, file_size_limit FROM storage.buckets WHERE id = 'cafe-assets';
-- Expected: 1 row (cafe-assets, public = true, 5242880).
