import { supabase } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type {
  ActivityLogRecord,
  BrandingThemeConfig,
  EntityStatus,
  FeatureModule,
  FranchiseModel,
  FranchiseRecord,
  MasterAnalyticsResponse,
  PlatformWelcomeSettings,
} from "../types/saas";

function requireClient() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function fetchMasterAnalytics(): Promise<MasterAnalyticsResponse> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<MasterAnalyticsResponse>("/master/analytics");
    if (!res.ok || !res.data) throw new Error(res.error || "Failed to load master analytics.");
    return res.data;
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("get_master_dashboard_analytics");
  if (error) throw new Error(error.message);
  return data as MasterAnalyticsResponse;
}

export async function fetchAllFranchises(): Promise<FranchiseRecord[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<FranchiseRecord[]>("/master/franchises");
    if (!res.ok) throw new Error(res.error || "Failed to load franchises.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("franchises")
    .select(
      `
      *,
      franchise_models (id, name, code, max_cafes, max_tables_per_cafe),
      cafes (id, status),
      franchise_members (user_id, is_active, profiles:user_id (id, email, full_name, is_active))
    `
    )
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data || []).map((row: any) => ({
    ...row,
    cafe_count: Array.isArray(row.cafes)
      ? row.cafes.filter((c: any) => c.status !== "ARCHIVED").length
      : 0,
    admin_emails: Array.isArray(row.franchise_members)
      ? row.franchise_members
          .filter((m: any) => m.is_active && m.profiles)
          .map((m: any) => ({
            user_id: m.user_id,
            email: m.profiles.email,
            full_name: m.profiles.full_name,
            is_active: m.profiles.is_active,
          }))
      : [],
  }));
}

export async function saveFranchise(input: {
  id?: string;
  name: string;
  franchise_code: string;
  logo_url?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  address?: string;
  model_id: string;
  status?: EntityStatus;
  feature_overrides?: Record<string, boolean>;
  branding_config?: BrandingThemeConfig;
}): Promise<{ success: boolean; franchise?: FranchiseRecord; error?: string }> {
  const payload = {
    name: input.name.trim(),
    franchise_code: input.franchise_code.trim().toUpperCase(),
    logo_url: input.logo_url?.trim() || null,
    contact_name: input.contact_name?.trim() || null,
    contact_email: input.contact_email?.trim() || null,
    contact_phone: input.contact_phone?.trim() || null,
    address: input.address?.trim() || null,
    model_id: input.model_id,
    status: input.status || "ACTIVE",
    feature_overrides: input.feature_overrides || {},
    ...(input.branding_config ? { branding_config: input.branding_config } : {}),
  };

  if (isSpringBackendEnabled) {
    const res = await apiRequest<FranchiseRecord>(
      input.id ? `/master/franchises/${input.id}` : "/master/franchises",
      { method: input.id ? "PUT" : "POST", body: payload }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to save franchise." };
    return { success: true, franchise: res.data };
  }

  const sb = requireClient();

  if (input.id) {
    const { data, error } = await sb
      .from("franchises")
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) return { success: false, error: error.message };
    return { success: true, franchise: data as FranchiseRecord };
  }

  const { data, error } = await sb.from("franchises").insert(payload).select("*").single();
  if (error) return { success: false, error: error.message };
  return { success: true, franchise: data as FranchiseRecord };
}

export async function updateFranchiseStatus(
  franchiseId: string,
  status: EntityStatus
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<FranchiseRecord>(`/master/franchises/${franchiseId}/status`, {
      method: "PATCH",
      body: { status },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { error } = await sb
    .from("franchises")
    .update({
      status,
      archived_at: status === "ARCHIVED" ? new Date().toISOString() : null,
    })
    .eq("id", franchiseId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchFeatureModules(): Promise<FeatureModule[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<FeatureModule[]>("/master/modules");
    if (!res.ok) throw new Error(res.error || "Failed to load feature modules.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("feature_modules")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as FeatureModule[];
}

export async function toggleGlobalFeatureModule(
  moduleKey: string,
  isGloballyEnabled: boolean
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<FeatureModule>(`/master/modules/${encodeURIComponent(moduleKey)}`, {
      method: "PATCH",
      body: { is_globally_enabled: isGloballyEnabled },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { error } = await sb
    .from("feature_modules")
    .update({ is_globally_enabled: isGloballyEnabled })
    .eq("module_key", moduleKey);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchFranchiseModels(): Promise<FranchiseModel[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<FranchiseModel[]>("/master/models");
    if (!res.ok) throw new Error(res.error || "Failed to load franchise models.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("franchise_models")
    .select("*, plan_features (module_key, is_enabled)")
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as FranchiseModel[];
}

export async function saveFranchiseModel(input: {
  id?: string;
  code: string;
  name: string;
  description?: string;
  max_cafes: number;
  max_tables_per_cafe: number;
  enabledModules: Record<string, boolean>;
}): Promise<{ success: boolean; model?: FranchiseModel; error?: string }> {
  const cleanCode = input.code.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
  const modelPayload = {
    code: cleanCode,
    name: input.name.trim(),
    description: input.description?.trim() || null,
    max_cafes: Math.max(1, Math.floor(input.max_cafes)),
    max_tables_per_cafe: Math.max(1, Math.floor(input.max_tables_per_cafe)),
  };

  if (isSpringBackendEnabled) {
    const res = await apiRequest<FranchiseModel>(
      input.id ? `/master/models/${input.id}` : "/master/models",
      {
        method: input.id ? "PUT" : "POST",
        body: { ...modelPayload, enabledModules: input.enabledModules },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to save franchise model." };
    return { success: true, model: res.data };
  }

  const sb = requireClient();

  let modelId = input.id;
  if (modelId) {
    const { error } = await sb.from("franchise_models").update(modelPayload).eq("id", modelId);
    if (error) return { success: false, error: error.message };
  } else {
    const { data, error } = await sb.from("franchise_models").insert(modelPayload).select("id").single();
    if (error || !data) return { success: false, error: error?.message || "Failed to create model" };
    modelId = data.id;
  }

  const featureRows = Object.entries(input.enabledModules).map(([module_key, is_enabled]) => ({
    model_id: modelId,
    module_key,
    is_enabled,
  }));

  if (featureRows.length > 0) {
    const { error: pfErr } = await sb
      .from("plan_features")
      .upsert(featureRows, { onConflict: "model_id,module_key" });
    if (pfErr) return { success: false, error: pfErr.message };
  }

  return { success: true };
}

export async function deleteUnusedFranchiseModel(modelId: string): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<void>(`/master/models/${modelId}`, { method: "DELETE" });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { count } = await sb
    .from("franchises")
    .select("id", { count: "exact", head: true })
    .eq("model_id", modelId);

  if ((count ?? 0) > 0) {
    return {
      success: false,
      error: `Cannot delete model: ${count} franchise(s) are currently assigned to it.`,
    };
  }

  const { error } = await sb.from("franchise_models").delete().eq("id", modelId).eq("is_system", false);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchPlatformActivityLogs(limit = 50): Promise<ActivityLogRecord[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<ActivityLogRecord[]>(`/master/activity-logs?limit=${limit}`);
    if (!res.ok) throw new Error(res.error || "Failed to load activity logs.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("activity_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data || []) as ActivityLogRecord[];
}

export async function fetchPlatformWelcomeSettings(): Promise<PlatformWelcomeSettings> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<PlatformWelcomeSettings>("/master/welcome-settings");
    if (!res.ok || !res.data) throw new Error(res.error || "Failed to load welcome settings.");
    return res.data;
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("platform_welcome_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();

  if (error || !data) {
    return {
      welcome_enabled: true,
      allow_cafe_customization: true,
      allowed_animation_styles: [
        "elegant_fade",
        "smooth_zoom",
        "floating_elements",
        "gradient_motion",
        "premium_luxury",
        "minimal",
      ],
      max_duration_seconds: 6,
      default_heading: "Welcome to {cafe_name}",
      default_subtitle: "Freshly Prepared · Crafted For You",
      default_message: "Your table is ready. Explore our menu and order effortlessly from your phone.",
      default_animation_style: "floating_elements",
      default_duration_seconds: 2.8,
      default_primary_color: "#132043",
      default_secondary_color: "#1b2b57",
      default_background_color: "#0b132b",
      default_accent_color: "#2f5fde",
    };
  }
  return data as PlatformWelcomeSettings;
}

export async function savePlatformWelcomeSettings(
  input: PlatformWelcomeSettings
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<PlatformWelcomeSettings>("/master/welcome-settings", {
      method: "PUT",
      body: input,
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const payload = {
    id: true,
    welcome_enabled: input.welcome_enabled,
    allow_cafe_customization: input.allow_cafe_customization,
    allowed_animation_styles:
      input.allowed_animation_styles.length > 0 ? input.allowed_animation_styles : ["minimal"],
    max_duration_seconds: Math.min(8, Math.max(1.5, Number(input.max_duration_seconds) || 6)),
    default_heading: input.default_heading.trim() || "Welcome to {cafe_name}",
    default_subtitle: input.default_subtitle.trim() || "Freshly Prepared · Crafted For You",
    default_message:
      input.default_message.trim() || "Your table is ready. Explore our menu and order effortlessly from your phone.",
    default_animation_style: input.default_animation_style,
    default_duration_seconds: Math.min(8, Math.max(1, Number(input.default_duration_seconds) || 2.8)),
    default_primary_color: input.default_primary_color,
    default_secondary_color: input.default_secondary_color,
    default_background_color: input.default_background_color,
    default_accent_color: input.default_accent_color,
  };

  const { error } = await sb.from("platform_welcome_settings").upsert(payload, { onConflict: "id" });
  if (error) return { success: false, error: error.message };
  return { success: true };
}
