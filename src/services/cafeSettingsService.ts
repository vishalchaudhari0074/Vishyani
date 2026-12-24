import { supabase } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type {
  ActivityLogRecord,
  CafeRecord,
  CafeSettingsRecord,
  CafeStaffMember,
  StaffPermissions,
} from "../types/saas";

function requireClient() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function fetchCafeDetailsAndSettings(cafeId: string): Promise<{
  cafe: CafeRecord;
  settings: CafeSettingsRecord;
  franchiseBranding?: Record<string, unknown>;
}> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<{
      cafe: CafeRecord;
      settings: CafeSettingsRecord;
      franchiseBranding?: Record<string, unknown>;
    }>(`/cafes/${cafeId}/settings`);
    if (!res.ok || !res.data) throw new Error(res.error || "Failed to load cafe settings.");
    return res.data;
  }
  const sb = requireClient();
  const [{ data: cafe, error: cafeErr }, { data: settings, error: setErr }] = await Promise.all([
    sb.from("cafes").select("*, franchises (branding_config)").eq("id", cafeId).single(),
    sb.from("cafe_settings").select("*").eq("cafe_id", cafeId).single(),
  ]);

  if (cafeErr || !cafe) throw new Error(cafeErr?.message || "Cafe not found");
  if (setErr || !settings) throw new Error(setErr?.message || "Cafe settings not found");

  const rawFranchise = (cafe as any).franchises;
  const franchiseBranding = Array.isArray(rawFranchise)
    ? rawFranchise[0]?.branding_config
    : rawFranchise?.branding_config;

  return {
    cafe: cafe as CafeRecord,
    settings: settings as CafeSettingsRecord,
    franchiseBranding: (franchiseBranding || {}) as Record<string, unknown>,
  };
}

export async function updateCafeBrandingAndSettings(
  cafeId: string,
  cafeUpdates: Partial<Pick<CafeRecord, "name" | "logo_url" | "address" | "contact_number" | "whatsapp_number" | "opening_hours">>,
  settingsUpdates: Partial<
    Pick<
      CafeSettingsRecord,
      | "tagline"
      | "currency_symbol"
      | "primary_color"
      | "secondary_color"
      | "background_color"
      | "accent_color"
      | "highlight_color"
      | "welcome_enabled"
      | "welcome_custom_override"
      | "welcome_heading"
      | "welcome_subtitle"
      | "welcome_message"
      | "welcome_logo_url"
      | "welcome_background_image_url"
      | "font_preference"
      | "animation_style"
      | "animation_duration"
      | "qr_headline"
      | "qr_subheadline"
      | "qr_footer_text"
      | "qr_card_config"
      | "sound_alarm_enabled"
      | "customer_settings"
    >
  >
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<unknown>(`/cafes/${cafeId}/settings`, {
      method: "PUT",
      body: { cafe: cafeUpdates, settings: settingsUpdates },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();

  if (Object.keys(cafeUpdates).length > 0) {
    const { error } = await sb.from("cafes").update(cafeUpdates).eq("id", cafeId);
    if (error) return { success: false, error: error.message };
  }

  if (Object.keys(settingsUpdates).length > 0) {
    const { error } = await sb.from("cafe_settings").update(settingsUpdates).eq("cafe_id", cafeId);
    if (error) return { success: false, error: error.message };
  }

  return { success: true };
}

export async function restoreCafeWelcomeDefaults(
  cafeId: string
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<unknown>(`/cafes/${cafeId}/settings/welcome/restore-defaults`, {
      method: "POST",
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { error } = await sb.rpc("restore_cafe_welcome_defaults", {
    p_cafe_id: cafeId,
  });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_ASSET_BYTES = 5 * 1024 * 1024; // 5 MB

export async function uploadCafeAsset(params: {
  franchiseId: string;
  cafeId?: string;
  folder: "logo" | "menu" | "welcome";
  file: File;
}): Promise<{ success: boolean; publicUrl?: string; error?: string }> {
  if (!ALLOWED_IMAGE_TYPES.has(params.file.type)) {
    return { success: false, error: "Only PNG, JPEG, and WebP images are allowed." };
  }
  if (params.file.size > MAX_ASSET_BYTES) {
    return { success: false, error: "Image must be 5 MB or smaller." };
  }

  if (isSpringBackendEnabled && params.cafeId) {
    const fd = new FormData();
    fd.append("folder", params.folder);
    fd.append("file", params.file);
    const res = await apiRequest<{ success: boolean; publicUrl?: string; error?: string }>(
      `/cafes/${params.cafeId}/uploads`,
      { method: "POST", formData: fd }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Upload failed." };
    return { success: true, publicUrl: res.data.publicUrl };
  }

  const sb = requireClient();
  const extFromType = params.file.type === "image/jpeg" ? "jpg" : params.file.type === "image/webp" ? "webp" : "png";
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extFromType}`;
  const path = params.cafeId
    ? `cafes/${params.franchiseId}/${params.cafeId}/${params.folder}/${safeName}`
    : `franchises/${params.franchiseId}/${params.folder}/${safeName}`;

  const { error } = await sb.storage.from("cafe-assets").upload(path, params.file, {
    upsert: false,
    contentType: params.file.type,
  });

  if (error) return { success: false, error: error.message };

  const { data } = sb.storage.from("cafe-assets").getPublicUrl(path);
  return { success: true, publicUrl: data.publicUrl };
}

export async function fetchCafeMembers(cafeId: string): Promise<CafeStaffMember[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CafeStaffMember[]>(`/cafes/${cafeId}/staff`);
    if (!res.ok) throw new Error(res.error || "Failed to load staff members.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("cafe_members")
    .select("*, profile:user_id (id, email, full_name, phone, is_active)")
    .eq("cafe_id", cafeId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []) as CafeStaffMember[];
}

export async function updateStaffMemberPermissions(
  memberId: string,
  cafeId: string,
  permissions: StaffPermissions,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CafeStaffMember>(`/cafes/${cafeId}/staff/${memberId}`, {
      method: "PATCH",
      body: { permissions, isActive },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { error } = await sb
    .from("cafe_members")
    .update({ permissions, is_active: isActive })
    .eq("id", memberId)
    .eq("cafe_id", cafeId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function removeStaffMember(
  memberId: string,
  cafeId: string
): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<void>(`/cafes/${cafeId}/staff/${memberId}`, { method: "DELETE" });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { error } = await sb
    .from("cafe_members")
    .delete()
    .eq("id", memberId)
    .eq("cafe_id", cafeId)
    .eq("role", "staff");
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchCafeActivityLogs(cafeId: string, limit = 50): Promise<ActivityLogRecord[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<ActivityLogRecord[]>(`/cafes/${cafeId}/activity-logs?limit=${limit}`);
    if (!res.ok) throw new Error(res.error || "Failed to load activity logs.");
    return res.data || [];
  }
  const sb = requireClient();
  const { data, error } = await sb
    .from("activity_logs")
    .select("*")
    .eq("cafe_id", cafeId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data || []) as ActivityLogRecord[];
}
