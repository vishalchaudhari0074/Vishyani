// Supabase Edge Function: admin-provision-user
// Securely provisions, resets passwords, or suspends Franchise Admins, Cafe Admins, and Staff.
// Verifies caller JWT and hierarchical authorization before using SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") || "";
  const allowedEnv = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const isVercelPreview = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
  const isAllowed =
    allowedEnv.length > 0
      ? allowedEnv.includes(origin)
      : isLocalhost || isVercelPreview;

  return {
    "Access-Control-Allow-Origin": isAllowed ? origin : allowedEnv[0] || "null",
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

interface ProvisionPayload {
  action:
    | "create_franchise_admin"
    | "create_cafe_admin"
    | "create_staff"
    | "reset_user_password"
    | "set_user_active"
    | "trigger_password_reset_email";
  email?: string;
  password?: string;
  fullName?: string;
  phone?: string;
  franchiseId?: string;
  cafeId?: string;
  targetUserId?: string;
  isActive?: boolean;
  suspendedReason?: string;
  permissions?: Record<string, boolean>;
  redirectTo?: string;
}

function jsonResponse(body: unknown, status = 200, corsHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function findAuthUserByEmail(
  adminClient: ReturnType<typeof createClient>,
  email: string
) {
  const perPage = 1000;
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) return null;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < perPage) return null;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed" }, 405, corsHeaders);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ success: false, error: "Server environment misconfigured" }, 500, corsHeaders);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ success: false, error: "Missing authorization token" }, 401, corsHeaders);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  try {
    const {
      data: { user: caller },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !caller) {
      return jsonResponse({ success: false, error: "Invalid or expired session" }, 401, corsHeaders);
    }

    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("id, email, is_active")
      .eq("id", caller.id)
      .single();

    if (!callerProfile?.is_active) {
      return jsonResponse({ success: false, error: "Account is suspended" }, 403, corsHeaders);
    }

    const payload = (await req.json()) as ProvisionPayload;

    // Determine caller roles
    const { data: masterRole } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id)
      .eq("role", "master_admin")
      .eq("is_active", true)
      .maybeSingle();

    const isMaster = Boolean(masterRole);

    const checkFranchiseAdmin = async (franchiseId: string) => {
      if (isMaster) return true;
      const { data } = await adminClient
        .from("franchise_members")
        .select("id")
        .eq("franchise_id", franchiseId)
        .eq("user_id", caller.id)
        .eq("is_active", true)
        .maybeSingle();
      return Boolean(data);
    };

    const checkCafeAdmin = async (cafeId: string) => {
      if (isMaster) return true;
      const { data: cafeRow } = await adminClient
        .from("cafes")
        .select("franchise_id")
        .eq("id", cafeId)
        .single();
      if (!cafeRow) return false;
      if (await checkFranchiseAdmin(cafeRow.franchise_id)) return true;

      const { data } = await adminClient
        .from("cafe_members")
        .select("id")
        .eq("cafe_id", cafeId)
        .eq("user_id", caller.id)
        .eq("role", "cafe_admin")
        .eq("is_active", true)
        .maybeSingle();
      return Boolean(data);
    };

    if (
      payload.action === "create_franchise_admin" ||
      payload.action === "create_cafe_admin" ||
      payload.action === "create_staff"
    ) {
      const email = payload.email?.trim().toLowerCase() || "";
      const password = payload.password || "";
      const fullName = payload.fullName?.trim() || "";

      if (!email || !email.includes("@")) {
        return jsonResponse({ success: false, error: "Valid email is required" }, 400, corsHeaders);
      }
      if (password.length < 8) {
        return jsonResponse({ success: false, error: "Password must be at least 8 characters" }, 400, corsHeaders);
      }

      let actorRole = "cafe_admin";
      if (isMaster) {
        actorRole = "master_admin";
      }

      if (payload.action === "create_franchise_admin") {
        if (!isMaster) {
          return jsonResponse({ success: false, error: "Only Master Admin can assign Franchise Admins" }, 403, corsHeaders);
        }
        if (!payload.franchiseId) {
          return jsonResponse({ success: false, error: "franchiseId is required" }, 400, corsHeaders);
        }
      }

      if (payload.action === "create_cafe_admin") {
        if (!payload.cafeId) {
          return jsonResponse({ success: false, error: "cafeId is required" }, 400, corsHeaders);
        }
        const { data: cafeRow } = await adminClient
          .from("cafes")
          .select("franchise_id")
          .eq("id", payload.cafeId)
          .single();
        if (!cafeRow || !(await checkFranchiseAdmin(cafeRow.franchise_id))) {
          return jsonResponse({ success: false, error: "Permission denied for this cafe" }, 403, corsHeaders);
        }
        if (!isMaster) actorRole = "franchise_admin";
        payload.franchiseId = cafeRow.franchise_id;
      }

      if (payload.action === "create_staff") {
        if (!payload.cafeId) {
          return jsonResponse({ success: false, error: "cafeId is required" }, 400, corsHeaders);
        }
        if (!(await checkCafeAdmin(payload.cafeId))) {
          return jsonResponse({ success: false, error: "Permission denied for this cafe" }, 403, corsHeaders);
        }
        const { data: cafeRow } = await adminClient
          .from("cafes")
          .select("franchise_id")
          .eq("id", payload.cafeId)
          .single();
        if (!isMaster && cafeRow && (await checkFranchiseAdmin(cafeRow.franchise_id))) {
          actorRole = "franchise_admin";
        }
        payload.franchiseId = cafeRow?.franchise_id;
      }

      // Paginated lookup to avoid silent truncation beyond 1,000 auth users
      let targetUser = await findAuthUserByEmail(adminClient, email);
      const userAlreadyExisted = Boolean(targetUser);

      if (targetUser) {
        // Prevent cross-tenant account hijacking or silent reactivation by non-master admins
        if (!isMaster) {
          const { data: targetMasterRole } = await adminClient
            .from("user_roles")
            .select("id")
            .eq("user_id", targetUser.id)
            .eq("role", "master_admin")
            .eq("is_active", true)
            .maybeSingle();

          if (targetMasterRole) {
            return jsonResponse({ success: false, error: "Cannot assign a platform administrator account." }, 403, corsHeaders);
          }

          const { data: existingProf } = await adminClient
            .from("profiles")
            .select("is_active")
            .eq("id", targetUser.id)
            .maybeSingle();

          if (existingProf && !existingProf.is_active) {
            return jsonResponse(
              { success: false, error: "This account is suspended. Contact a Master Admin to reactivate it." },
              403,
              corsHeaders
            );
          }

          const { data: otherFran } = await adminClient
            .from("franchise_members")
            .select("franchise_id")
            .eq("user_id", targetUser.id)
            .eq("is_active", true);
          const hasOtherFran = (otherFran || []).some((m) => m.franchise_id !== payload.franchiseId);

          const { data: otherCafe } = await adminClient
            .from("cafe_members")
            .select("franchise_id")
            .eq("user_id", targetUser.id)
            .eq("is_active", true);
          const hasOtherCafe = (otherCafe || []).some((m) => m.franchise_id !== payload.franchiseId);

          if (hasOtherFran || hasOtherCafe) {
            return jsonResponse(
              { success: false, error: "This email already belongs to another franchise organization." },
              409,
              corsHeaders
            );
          }
        }
      } else {
        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (createErr || !created.user) {
          return jsonResponse({ success: false, error: createErr?.message || "Failed to create auth user" }, 400, corsHeaders);
        }
        targetUser = created.user;
      }

      if (!userAlreadyExisted) {
        await adminClient.from("profiles").upsert({
          id: targetUser.id,
          email,
          full_name: fullName || email.split("@")[0],
          phone: payload.phone?.trim() || null,
          is_active: true,
        });
      }

      if (payload.action === "create_franchise_admin" && payload.franchiseId) {
        const { error: memErr } = await adminClient.from("franchise_members").upsert(
          {
            franchise_id: payload.franchiseId,
            user_id: targetUser.id,
            role: "franchise_admin",
            is_active: true,
            assigned_by: caller.id,
          },
          { onConflict: "franchise_id,user_id" }
        );
        if (memErr) return jsonResponse({ success: false, error: memErr.message }, 400, corsHeaders);
      } else if (payload.cafeId && payload.franchiseId) {
        const role = payload.action === "create_cafe_admin" ? "cafe_admin" : "staff";
        const defaultPerms =
          role === "cafe_admin"
            ? { orders: true, menu: true, tables: true, qr: true, rewards: true, reports: true, settings: true, staff: true }
            : payload.permissions || { orders: true, menu: false, tables: true, qr: false, rewards: false, reports: false, settings: false, staff: false };

        const { error: cmErr } = await adminClient.from("cafe_members").upsert(
          {
            franchise_id: payload.franchiseId,
            cafe_id: payload.cafeId,
            user_id: targetUser.id,
            role,
            permissions: defaultPerms,
            is_active: true,
            assigned_by: caller.id,
          },
          { onConflict: "cafe_id,user_id" }
        );
        if (cmErr) return jsonResponse({ success: false, error: cmErr.message }, 400, corsHeaders);
      }

      await adminClient.from("activity_logs").insert({
        actor_user_id: caller.id,
        actor_email: callerProfile.email,
        actor_role: actorRole,
        franchise_id: payload.franchiseId || null,
        cafe_id: payload.cafeId || null,
        action: payload.action.toUpperCase(),
        entity_type: "profiles",
        entity_id: targetUser.id,
        details: { target_email: email, reused_existing: userAlreadyExisted },
      });

      return jsonResponse({ success: true, userId: targetUser.id, email }, 200, corsHeaders);
    }

    if (payload.action === "trigger_password_reset_email") {
      const email = payload.email?.trim().toLowerCase() || "";
      if (!email || !email.includes("@")) {
        return jsonResponse({ success: false, error: "Valid email is required" }, 400, corsHeaders);
      }
      if (!isMaster) {
        return jsonResponse({ success: false, error: "Only Master Admin can trigger password reset links directly" }, 403, corsHeaders);
      }
      const { error: resetErr } = await adminClient.auth.resetPasswordForEmail(email, {
        redirectTo: payload.redirectTo,
      });
      if (resetErr) return jsonResponse({ success: false, error: resetErr.message }, 400, corsHeaders);
      return jsonResponse({ success: true, email }, 200, corsHeaders);
    }

    if (payload.action === "reset_user_password" || payload.action === "set_user_active") {
      if (!payload.targetUserId) {
        return jsonResponse({ success: false, error: "targetUserId is required" }, 400, corsHeaders);
      }

      let allowed = isMaster;
      let actorRole = isMaster ? "master_admin" : "cafe_admin";
      if (!allowed && payload.franchiseId) {
        const isFranAdmin = await checkFranchiseAdmin(payload.franchiseId);
        if (isFranAdmin) {
          const { data: targetCafeMember } = await adminClient
            .from("cafe_members")
            .select("id")
            .eq("user_id", payload.targetUserId)
            .eq("franchise_id", payload.franchiseId)
            .maybeSingle();
          allowed = Boolean(targetCafeMember);
          actorRole = "franchise_admin";
        }
      }
      if (!allowed && payload.cafeId) {
        const isCAdmin = await checkCafeAdmin(payload.cafeId);
        if (isCAdmin) {
          const { data: targetStaff } = await adminClient
            .from("cafe_members")
            .select("id")
            .eq("user_id", payload.targetUserId)
            .eq("cafe_id", payload.cafeId)
            .eq("role", "staff")
            .maybeSingle();
          allowed = Boolean(targetStaff);
          actorRole = "cafe_admin";
        }
      }

      if (!allowed) {
        return jsonResponse({ success: false, error: "Permission denied" }, 403, corsHeaders);
      }

      // Prevent non-master admins from globally suspending/resetting a user who belongs to other tenants
      if (!isMaster) {
        const { data: targetMaster } = await adminClient
          .from("user_roles")
          .select("id")
          .eq("user_id", payload.targetUserId)
          .eq("role", "master_admin")
          .eq("is_active", true)
          .maybeSingle();

        if (targetMaster) {
          return jsonResponse({ success: false, error: "Cannot modify a platform administrator account." }, 403, corsHeaders);
        }

        const { data: memberRows } = await adminClient
          .from("cafe_members")
          .select("cafe_id, franchise_id")
          .eq("user_id", payload.targetUserId)
          .eq("is_active", true);

        const outsideScope = (memberRows || []).some((m) =>
          payload.franchiseId ? m.franchise_id !== payload.franchiseId : m.cafe_id !== payload.cafeId
        );
        if (outsideScope) {
          return jsonResponse(
            {
              success: false,
              error:
                "This user belongs to multiple cafes/franchises. Deactivate their cafe membership instead of modifying their global account.",
            },
            403,
            corsHeaders
          );
        }
      }

      if (payload.action === "reset_user_password") {
        if (!payload.password || payload.password.length < 8) {
          return jsonResponse({ success: false, error: "New password must be at least 8 characters" }, 400, corsHeaders);
        }
        const { error: updErr } = await adminClient.auth.admin.updateUserById(payload.targetUserId, {
          password: payload.password,
        });
        if (updErr) return jsonResponse({ success: false, error: updErr.message }, 400, corsHeaders);
      } else {
        const { error: suspErr } = await adminClient
          .from("profiles")
          .update({
            is_active: Boolean(payload.isActive),
            suspended_reason: payload.isActive ? null : payload.suspendedReason || "Suspended by administrator",
          })
          .eq("id", payload.targetUserId);
        if (suspErr) return jsonResponse({ success: false, error: suspErr.message }, 400, corsHeaders);
      }

      await adminClient.from("activity_logs").insert({
        actor_user_id: caller.id,
        actor_email: callerProfile.email,
        actor_role: actorRole,
        franchise_id: payload.franchiseId || null,
        cafe_id: payload.cafeId || null,
        action: payload.action.toUpperCase(),
        entity_type: "profiles",
        entity_id: payload.targetUserId,
        details: { isActive: payload.isActive },
      });

      return jsonResponse({ success: true }, 200, corsHeaders);
    }

    return jsonResponse({ success: false, error: "Unsupported action" }, 400, corsHeaders);
  } catch (err) {
    return jsonResponse({ success: false, error: err instanceof Error ? err.message : "Internal error" }, 500, corsHeaders);
  }
});
