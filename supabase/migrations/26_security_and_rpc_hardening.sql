-- ============================================================================
-- 26_security_and_rpc_hardening.sql
-- ============================================================================
-- Purpose:
--   Additive, non-destructive security and correctness hardening addressing
--   findings from PROJECT_AUDIT_REPORT.md without altering existing tables,
--   columns, historical data, or customer QR URLs:
--     1. Storage policies: enforce cafe_id -> franchise_id ownership check,
--        add UUID regex guards on UPDATE/DELETE, and disallow image/svg+xml.
--     2. Helper RPCs: block arbitrary p_user_id probing by non-master users.
--     3. create_order(): cap items array length (50) and guard UUID parsing.
--     4. update_order_status(): enforce order_management feature module,
--        prevent invalid transitions from Completed/Cancelled, and log true
--        actor_role (master_admin / cafe_admin / staff).
--     5. Rewards RPCs: enforce PENDING status on approve/reject, expiry_date,
--        visit_number range, and order phone ownership on submit_reward_claim.
--     6. Analytics RPCs: fix totalAdmins double-counting and per-cafe timezone.
--     7. Add missing updated_at trigger on platform_welcome_settings.
--
-- Idempotency:
--   Safe to execute repeatedly.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. STORAGE BUCKET & TENANT-SAFE POLICIES (remove SVG stored-XSS vector)
-- ----------------------------------------------------------------------------
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
WHERE id = 'cafe-assets';

DROP POLICY IF EXISTS cafe_assets_authenticated_write ON storage.objects;
CREATE POLICY cafe_assets_authenticated_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'cafe-assets'
    AND (
      public.is_master_admin()
      OR (
        (storage.foldername(name))[1] = 'franchises'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
      )
      OR (
        (storage.foldername(name))[1] = 'cafes'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND (storage.foldername(name))[3] ~ '^[0-9a-fA-F-]{36}$'
        AND EXISTS (
          SELECT 1 FROM public.cafes c
          WHERE c.id = ((storage.foldername(name))[3])::UUID
            AND c.franchise_id = ((storage.foldername(name))[2])::UUID
        )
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
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
      )
      OR (
        (storage.foldername(name))[1] = 'cafes'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND (storage.foldername(name))[3] ~ '^[0-9a-fA-F-]{36}$'
        AND EXISTS (
          SELECT 1 FROM public.cafes c
          WHERE c.id = ((storage.foldername(name))[3])::UUID
            AND c.franchise_id = ((storage.foldername(name))[2])::UUID
        )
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
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
      )
      OR (
        (storage.foldername(name))[1] = 'cafes'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND (storage.foldername(name))[3] ~ '^[0-9a-fA-F-]{36}$'
        AND EXISTS (
          SELECT 1 FROM public.cafes c
          WHERE c.id = ((storage.foldername(name))[3])::UUID
            AND c.franchise_id = ((storage.foldername(name))[2])::UUID
        )
        AND (
          public.is_franchise_admin(((storage.foldername(name))[2])::UUID)
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'menu')
          OR public.has_cafe_permission(((storage.foldername(name))[3])::UUID, 'settings')
        )
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 2. PREVENT ARBITRARY p_user_id PROBING IN AUTH HELPER FUNCTIONS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._can_inspect_user(p_target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    auth.uid() IS NULL -- Internal trigger / service-role context
    OR p_target_user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.id = auth.uid()
        AND p.is_active = TRUE
        AND ur.role = 'master_admin'
        AND ur.is_active = TRUE
    );
$$;
REVOKE ALL ON FUNCTION public._can_inspect_user(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_active_user(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public._can_inspect_user(p_user_id)
    AND EXISTS (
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
  SELECT public._can_inspect_user(p_user_id)
    AND public.is_active_user(p_user_id)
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
  SELECT public._can_inspect_user(p_user_id)
    AND public.is_active_user(p_user_id)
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
  SELECT public._can_inspect_user(p_user_id)
    AND public.is_active_user(p_user_id)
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
  SELECT public._can_inspect_user(p_user_id)
    AND public.is_active_user(p_user_id)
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
  SELECT public._can_inspect_user(p_user_id)
    AND public.is_active_user(p_user_id)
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
-- 3. HARDEN update_order_status() (transitions + module flag + true actor_role)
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
  v_actor_role public.app_role;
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

  IF NOT public.is_master_admin(v_uid) AND NOT public.has_cafe_feature(v_order.cafe_id, 'order_management') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Order management module is disabled for this cafe');
  END IF;

  IF v_order.status = p_new_status THEN
    RETURN jsonb_build_object('success', TRUE);
  END IF;

  IF v_order.status IN ('Completed', 'Cancelled') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', format('Cannot change status of a %s order.', v_order.status));
  END IF;

  IF public.is_master_admin(v_uid) THEN
    v_actor_role := 'master_admin';
  ELSIF public.is_cafe_admin(v_order.cafe_id, v_uid) THEN
    v_actor_role := 'cafe_admin';
  ELSE
    v_actor_role := 'staff';
  END IF;

  UPDATE public.orders
  SET status = p_new_status, updated_at = NOW()
  WHERE id = p_order_id;

  INSERT INTO public.activity_logs (
    actor_user_id, actor_role, franchise_id, cafe_id, action, entity_type, entity_id, details
  ) VALUES (
    v_uid,
    v_actor_role,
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

-- ----------------------------------------------------------------------------
-- 4. HARDEN REWARD RPCs (PENDING check, expiry_date, visit range, order owner)
-- ----------------------------------------------------------------------------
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

  IF v_campaign.expiry_date IS NOT NULL AND v_campaign.expiry_date < NOW() THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'This reward campaign has expired.');
  END IF;

  IF p_visit_number IS NULL OR p_visit_number < 1 OR p_visit_number > v_campaign.required_visits THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid visit number for this campaign.');
  END IF;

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
    WHERE o.cafe_id = v_cafe.cafe_id
      AND o.order_number = TRIM(p_order_number)
      AND o.customer_phone = v_clean_phone
    LIMIT 1;
  END IF;

  INSERT INTO public.reward_verification_requests (
    franchise_id, cafe_id, reward_id, customer_phone, customer_name,
    order_uuid, order_id, visit_number, cycle_number, activity_type, request_status
  ) VALUES (
    v_cafe.franchise_id, v_cafe.cafe_id, v_campaign.id, v_clean_phone, v_clean_name,
    v_order_uuid,
    CASE WHEN v_order_uuid IS NOT NULL THEN TRIM(p_order_number) ELSE NULL END,
    p_visit_number, v_profile.cycle_number, p_activity_type, 'PENDING'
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

CREATE OR REPLACE FUNCTION public.approve_reward_claim(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_actor_role public.app_role;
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

  IF v_req.request_status <> 'PENDING' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', format('Only PENDING requests can be approved (current status: %s).', v_req.request_status));
  END IF;

  SELECT * INTO v_campaign FROM public.rewards WHERE id = v_req.reward_id;
  IF v_campaign.expiry_date IS NOT NULL AND v_campaign.expiry_date < NOW() THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Reward campaign has expired.');
  END IF;

  v_actor_role := CASE WHEN public.is_cafe_admin(v_req.cafe_id, v_uid) THEN 'cafe_admin'::public.app_role ELSE 'staff'::public.app_role END;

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
    v_uid, v_email, v_actor_role, v_req.franchise_id, v_req.cafe_id,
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

  IF v_req.request_status <> 'PENDING' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', format('Only PENDING requests can be rejected (current status: %s).', v_req.request_status));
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

-- ----------------------------------------------------------------------------
-- 5. ANALYTICS FIXES (no double-count totalAdmins + per-cafe timezone)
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
      SELECT COUNT(*) FROM (
        SELECT user_id FROM public.franchise_members WHERE is_active = TRUE
        UNION
        SELECT user_id FROM public.cafe_members WHERE is_active = TRUE AND role = 'cafe_admin'
      ) uniq_admins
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
      SELECT COALESCE(SUM(o.total_amount), 0)
      FROM public.orders o
      JOIN public.cafes c ON c.id = o.cafe_id
      WHERE o.franchise_id = p_franchise_id
        AND o.status <> 'Cancelled'
        AND o.created_at >= date_trunc('day', NOW() AT TIME ZONE COALESCE(NULLIF(c.timezone, ''), 'Asia/Kolkata'))
                            AT TIME ZONE COALESCE(NULLIF(c.timezone, ''), 'Asia/Kolkata')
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

-- ----------------------------------------------------------------------------
-- 6. MISSING updated_at TRIGGER ON platform_welcome_settings
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_platform_welcome_settings_updated_at ON public.platform_welcome_settings;
CREATE TRIGGER trg_platform_welcome_settings_updated_at
  BEFORE UPDATE ON public.platform_welcome_settings
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. HARDEN create_order() (items array cap & safe UUID parsing)
-- ----------------------------------------------------------------------------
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
  v_item_id_text TEXT;
  v_item_uuid UUID;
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

  IF jsonb_array_length(p_items) > 50 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Too many items in a single order (maximum 50 line items).');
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

  SELECT COUNT(*) INTO v_recent_count
  FROM public.orders o
  WHERE o.table_id = v_qr.table_id
    AND o.created_at >= (NOW() - INTERVAL '2 minutes');

  IF v_recent_count >= 5 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Too many orders placed from this table. Please wait a moment.');
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item ->> 'quantity')::INT, 0);
    IF v_qty < 1 OR v_qty > 99 THEN
      RETURN jsonb_build_object('success', FALSE, 'error', 'Item quantity must be between 1 and 99.');
    END IF;

    v_item_id_text := TRIM(COALESCE(v_item ->> 'menuItemId', ''));
    IF v_item_id_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid menu item identifier.');
    END IF;
    v_item_uuid := v_item_id_text::UUID;

    SELECT * INTO v_menu_row
    FROM public.menu_items mi
    WHERE mi.id = v_item_uuid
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

  v_local_date := to_char(NOW() AT TIME ZONE COALESCE(NULLIF(v_qr.timezone, ''), 'Asia/Kolkata'), 'YYYYMMDD');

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
        v_clean_name, v_clean_phone, v_total, v_total, 'New', LEFT(COALESCE(p_notes, ''), 500), v_created_at
      )
      RETURNING id INTO v_order_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 8 THEN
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
