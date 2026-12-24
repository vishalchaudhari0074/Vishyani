import { supabase } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type {
  BrandingThemeConfig,
  CafeRecord,
  EntityStatus,
  FranchiseAnalyticsResponse,
} from "../types/saas";

function requireClient() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function fetchFranchiseAnalytics(
  franchiseId: string,
  days = 30
): Promise<FranchiseAnalyticsResponse> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<FranchiseAnalyticsResponse>(
      `/franchises/${franchiseId}/analytics?days=${days}`
    );
    if (!res.ok || !res.data) throw new Error(res.error || "Failed to load franchise analytics.");
    return res.data;
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("get_franchise_dashboard_analytics", {
    p_franchise_id: franchiseId,
    p_days: days,
  });
  if (error) throw new Error(error.message);
  return data as FranchiseAnalyticsResponse;
}

export async function fetchFranchiseCafes(franchiseId: string): Promise<CafeRecord[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CafeRecord[]>(`/franchises/${franchiseId}/cafes`);
    if (!res.ok) throw new Error(res.error || "Failed to load franchise cafes.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("cafes")
    .select(
      `
      *,
      cafe_settings (primary_color, accent_color, highlight_color, tagline, qr_card_config),
      cafe_members (user_id, role, is_active, profiles:user_id (id, email, full_name, is_active))
    `
    )
    .eq("franchise_id", franchiseId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data || []).map((row: any) => ({
    ...row,
    cafe_settings: Array.isArray(row.cafe_settings) ? row.cafe_settings[0] || null : row.cafe_settings || null,
    admin_members: Array.isArray(row.cafe_members)
      ? row.cafe_members
          .filter((m: any) => m.is_active && m.role === "cafe_admin" && m.profiles)
          .map((m: any) => ({
            user_id: m.user_id,
            email: m.profiles.email,
            full_name: m.profiles.full_name,
            role: m.role,
            is_active: m.profiles.is_active,
          }))
      : [],
  }));
}

export async function saveCafe(input: {
  id?: string;
  franchise_id: string;
  name: string;
  cafe_code: string;
  public_code: string;
  logo_url?: string;
  address?: string;
  contact_number?: string;
  whatsapp_number?: string;
  opening_hours?: string;
  status?: EntityStatus;
  feature_config?: Record<string, boolean>;
  allowedFranchiseFeatures?: Record<string, boolean>;
  branding?: BrandingThemeConfig;
}): Promise<{ success: boolean; cafe?: CafeRecord; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CafeRecord>(
      input.id
        ? `/franchises/${input.franchise_id}/cafes/${input.id}`
        : `/franchises/${input.franchise_id}/cafes`,
      {
        method: input.id ? "PUT" : "POST",
        body: {
          name: input.name.trim(),
          cafe_code: input.cafe_code.trim().toUpperCase(),
          public_code: input.public_code.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"),
          logo_url: input.logo_url?.trim() || null,
          address: input.address?.trim() || null,
          contact_number: input.contact_number?.trim() || null,
          whatsapp_number: input.whatsapp_number?.trim() || null,
          opening_hours: input.opening_hours?.trim() || "09:00 AM - 11:00 PM",
          status: input.status || "ACTIVE",
          feature_config: input.feature_config || {},
          branding: input.branding || {},
        },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to save cafe." };
    return { success: true, cafe: res.data };
  }
  const sb = requireClient();

  // Sanitize cafe feature_config so Franchise Admin never enables a module disabled by Master Admin
  const sanitizedFeatures: Record<string, boolean> = {};
  if (input.feature_config) {
    for (const [k, v] of Object.entries(input.feature_config)) {
      if (input.allowedFranchiseFeatures && !input.allowedFranchiseFeatures[k] && v) {
        sanitizedFeatures[k] = false;
      } else {
        sanitizedFeatures[k] = Boolean(v);
      }
    }
  }

  const payload = {
    franchise_id: input.franchise_id,
    name: input.name.trim(),
    cafe_code: input.cafe_code.trim().toUpperCase(),
    public_code: input.public_code
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-"),
    logo_url: input.logo_url?.trim() || null,
    address: input.address?.trim() || null,
    contact_number: input.contact_number?.trim() || null,
    whatsapp_number: input.whatsapp_number?.trim() || null,
    opening_hours: input.opening_hours?.trim() || "09:00 AM - 11:00 PM",
    status: input.status || "ACTIVE",
    feature_config: sanitizedFeatures,
  };

  if (input.id) {
    const { data, error } = await sb
      .from("cafes")
      .update(payload)
      .eq("id", input.id)
      .eq("franchise_id", input.franchise_id)
      .select("*")
      .single();
    if (error) return { success: false, error: error.message };
    if (input.branding) {
      let mergedQrConfig: Record<string, unknown> | undefined;
      if (input.branding.paper_color) {
        const { data: existingSettings } = await sb
          .from("cafe_settings")
          .select("qr_card_config")
          .eq("cafe_id", input.id)
          .maybeSingle();
        mergedQrConfig = {
          ...((existingSettings?.qr_card_config as Record<string, unknown>) || {}),
          paper_color: input.branding.paper_color,
        };
      }
      const { error: setErr } = await sb
        .from("cafe_settings")
        .update({
          ...(input.branding.primary_color ? { primary_color: input.branding.primary_color } : {}),
          ...(input.branding.accent_color ? { accent_color: input.branding.accent_color } : {}),
          ...(input.branding.highlight_color ? { highlight_color: input.branding.highlight_color } : {}),
          ...(input.branding.tagline ? { tagline: input.branding.tagline } : {}),
          ...(mergedQrConfig ? { qr_card_config: mergedQrConfig } : {}),
        })
        .eq("cafe_id", input.id);
      if (setErr) return { success: false, error: setErr.message };
    }
    return { success: true, cafe: data as CafeRecord };
  }

  const { data, error } = await sb.from("cafes").insert(payload).select("*").single();
  if (error) return { success: false, error: error.message };
  if (input.branding && data?.id) {
    let mergedQrConfig: Record<string, unknown> | undefined;
    if (input.branding.paper_color) {
      const { data: existingSettings } = await sb
        .from("cafe_settings")
        .select("qr_card_config")
        .eq("cafe_id", data.id)
        .maybeSingle();
      mergedQrConfig = {
        ...((existingSettings?.qr_card_config as Record<string, unknown>) || {}),
        paper_color: input.branding.paper_color,
      };
    }
    const { error: setErr } = await sb
      .from("cafe_settings")
      .update({
        ...(input.branding.primary_color ? { primary_color: input.branding.primary_color } : {}),
        ...(input.branding.accent_color ? { accent_color: input.branding.accent_color } : {}),
        ...(input.branding.highlight_color ? { highlight_color: input.branding.highlight_color } : {}),
        ...(input.branding.tagline ? { tagline: input.branding.tagline } : {}),
        ...(mergedQrConfig ? { qr_card_config: mergedQrConfig } : {}),
      })
      .eq("cafe_id", data.id);
    if (setErr) return { success: false, error: setErr.message };
  }
  return { success: true, cafe: data as CafeRecord };
}

export async function updateFranchiseBranding(params: {
  franchiseId: string;
  brandingConfig: BrandingThemeConfig;
  logoUrl?: string | null;
  applyToCafes?: boolean;
}): Promise<{ success: boolean; branding_config?: BrandingThemeConfig; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<{ success: boolean; branding_config?: BrandingThemeConfig; error?: string }>(
      `/franchises/${params.franchiseId}/branding`,
      {
        method: "PUT",
        body: {
          brandingConfig: params.brandingConfig,
          logoUrl: params.logoUrl !== undefined ? params.logoUrl : null,
          applyToCafes: Boolean(params.applyToCafes),
        },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to update branding." };
    return { success: true, branding_config: res.data.branding_config || params.brandingConfig };
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("update_franchise_branding", {
    p_franchise_id: params.franchiseId,
    p_branding_config: params.brandingConfig,
    p_logo_url: params.logoUrl !== undefined ? params.logoUrl : null,
    p_apply_to_cafes: Boolean(params.applyToCafes),
  });
  if (error) return { success: false, error: error.message };
  return {
    success: true,
    branding_config: (data as any)?.branding_config || params.brandingConfig,
  };
}

export async function updateCafeStatus(
  cafeId: string,
  franchiseId: string,
  status: EntityStatus
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CafeRecord>(`/franchises/${franchiseId}/cafes/${cafeId}/status`, {
      method: "PATCH",
      body: { status },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { error } = await sb
    .from("cafes")
    .update({
      status,
      archived_at: status === "ARCHIVED" ? new Date().toISOString() : null,
    })
    .eq("id", cafeId)
    .eq("franchise_id", franchiseId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}
