import { supabase, isSupabaseConfigured } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type {
  RewardCampaign,
  RewardActivity,
  CustomerRewardState,
  RewardVerificationRequest,
  RewardStampHistory,
  RewardActivityType,
  RewardStatus,
  RewardRequestStatus,
} from "../types";
import { normalizeIndianPhone } from "../utils/orderUtils";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizePhone(phone: string): string {
  return normalizeIndianPhone(phone);
}

function mapCampaign(row: any): RewardCampaign {
  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    requiredVisits: Number(row.required_visits || 5),
    expiryDate: row.expiry_date,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapActivity(row: any): RewardActivity {
  return {
    id: row.id,
    rewardId: row.reward_id,
    visitNumber: Number(row.visit_number),
    activityType: row.activity_type as RewardActivityType,
    title: row.title,
    description: row.description || "",
    externalUrl: row.external_url || undefined,
    isActive: Boolean(row.is_active),
  };
}

function mapProfile(row: any): CustomerRewardState {
  return {
    id: row.id,
    customerPhone: row.customer_phone,
    customerName: row.customer_name || "",
    rewardId: row.reward_id,
    currentVisitCount: Number(row.current_visit_count || 0),
    currentStampCount: Number(row.current_stamp_count || 0),
    cycleNumber: Number(row.cycle_number || 1),
    status: (row.status || "ACTIVE") as RewardStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRequest(row: any): RewardVerificationRequest {
  return {
    id: row.id,
    customerPhone: row.customer_phone,
    customerName: row.customer_name || "Customer",
    rewardId: row.reward_id,
    orderId: row.order_id || undefined,
    visitNumber: Number(row.visit_number),
    cycleNumber: Number(row.cycle_number || 1),
    activityType: row.activity_type as RewardActivityType,
    requestStatus: row.request_status as RewardRequestStatus,
    rejectionReason: row.rejection_reason || undefined,
    submittedAt: row.submitted_at,
    verifiedAt: row.verified_at || undefined,
    verifiedBy: row.verified_by || undefined,
  };
}

// ============================================================
// 1. CUSTOMER QR RPC FUNCTIONS
// ============================================================

export async function fetchCustomerRewardContext(params: {
  cafePublicCode: string;
  tableToken: string;
  customerPhone: string;
}): Promise<{
  success: boolean;
  disabled?: boolean;
  campaign: RewardCampaign | null;
  activities: RewardActivity[];
  profile: CustomerRewardState | null;
  activeRequest: RewardVerificationRequest | null;
  allRequests: RewardVerificationRequest[];
  stampHistory: RewardStampHistory[];
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      campaign: null,
      activities: [],
      profile: null,
      activeRequest: null,
      allRequests: [],
      stampHistory: [],
      error: "Database unavailable.",
    };
  }

  const { data, error } = await supabase.rpc("get_customer_reward_profile", {
    p_cafe_public_code: params.cafePublicCode,
    p_table_token: params.tableToken,
    p_customer_phone: params.customerPhone || "",
  });

  if (error || !data) {
    return {
      success: false,
      campaign: null,
      activities: [],
      profile: null,
      activeRequest: null,
      allRequests: [],
      stampHistory: [],
      error: error?.message || "Failed to load rewards.",
    };
  }

  if (!data.success) {
    return {
      success: false,
      disabled: Boolean(data.disabled),
      campaign: null,
      activities: [],
      profile: null,
      activeRequest: null,
      allRequests: [],
      stampHistory: [],
      error: data.error,
    };
  }

  const allRequests = (data.requests || []) as RewardVerificationRequest[];
  const profile = (data.profile as CustomerRewardState | null) || null;
  const activeCycle = profile?.cycleNumber || 1;
  const activeRequest =
    allRequests.find((r) => r.requestStatus === "PENDING" && r.cycleNumber === activeCycle) || null;

  return {
    success: true,
    campaign: (data.campaign as RewardCampaign | null) || null,
    activities: (data.activities || []) as RewardActivity[],
    profile,
    activeRequest,
    allRequests,
    stampHistory: (data.stampHistory || []) as RewardStampHistory[],
  };
}

export async function submitRewardVerificationRequest(params: {
  cafePublicCode: string;
  tableToken: string;
  customerPhone: string;
  customerName: string;
  visitNumber: number;
  activityType: RewardActivityType;
  orderNumber?: string;
}): Promise<{ success: boolean; message?: string; requestId?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, message: "Database connection unavailable." };
  }

  const { data, error } = await supabase.rpc("submit_reward_claim", {
    p_cafe_public_code: params.cafePublicCode,
    p_table_token: params.tableToken,
    p_customer_phone: params.customerPhone,
    p_customer_name: params.customerName,
    p_visit_number: params.visitNumber,
    p_activity_type: params.activityType,
    p_order_number: params.orderNumber || null,
  });

  if (error || !data) {
    return { success: false, message: error?.message || "Failed to submit claim." };
  }

  const res = data as { success: boolean; error?: string; requestId?: string };
  if (!res.success) {
    return { success: false, message: res.error || "Claim rejected." };
  }

  return { success: true, requestId: res.requestId };
}

// ============================================================
// 2. ADMIN REWARD MANAGEMENT (CAFE-SCOPED)
// ============================================================

export async function fetchActiveRewardCampaign(cafeId: string): Promise<{
  campaign: RewardCampaign | null;
  activities: RewardActivity[];
}> {
  if (!isSupabaseConfigured || !supabase || !UUID_REGEX.test(cafeId)) {
    return { campaign: null, activities: [] };
  }

  const { data: camp, error } = await supabase
    .from("rewards")
    .select("*")
    .eq("cafe_id", cafeId)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!camp) return { campaign: null, activities: [] };

  const { data: acts, error: actErr } = await supabase
    .from("reward_activities")
    .select("*")
    .eq("cafe_id", cafeId)
    .eq("reward_id", camp.id)
    .order("visit_number", { ascending: true });

  if (actErr) throw new Error(actErr.message);

  return {
    campaign: mapCampaign(camp),
    activities: (acts || []).map(mapActivity),
  };
}

export async function saveRewardCampaign(params: {
  franchiseId: string;
  cafeId: string;
  campaign: Partial<RewardCampaign>;
}): Promise<{ success: boolean; campaign?: RewardCampaign; error?: string }> {
  const name = (params.campaign.name || "").trim();
  if (name.length < 2) {
    return { success: false, error: "Reward name must be at least 2 characters." };
  }
  const requiredVisits = Math.max(1, Math.min(30, Number(params.campaign.requiredVisits || 5)));

  if (isSpringBackendEnabled) {
    const isUpdate = Boolean(params.campaign.id && UUID_REGEX.test(params.campaign.id));
    const res = await apiRequest<RewardCampaign>(
      isUpdate
        ? `/cafes/${params.cafeId}/rewards/campaigns/${params.campaign.id}`
        : `/cafes/${params.cafeId}/rewards/campaigns`,
      {
        method: isUpdate ? "PUT" : "POST",
        body: {
          name,
          description: (params.campaign.description || "").trim(),
          requiredVisits,
          expiryDate: params.campaign.expiryDate || null,
          isActive: params.campaign.isActive ?? true,
        },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to save campaign." };
    return { success: true, campaign: res.data };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  if (params.campaign.id && UUID_REGEX.test(params.campaign.id)) {
    const { data, error } = await supabase
      .from("rewards")
      .update({
        name,
        description: (params.campaign.description || "").trim(),
        required_visits: requiredVisits,
        expiry_date: params.campaign.expiryDate || null,
        is_active: params.campaign.isActive ?? true,
      })
      .eq("id", params.campaign.id)
      .eq("cafe_id", params.cafeId)
      .select("*")
      .single();

    if (error || !data) return { success: false, error: error?.message || "Failed to update campaign." };
    return { success: true, campaign: mapCampaign(data) };
  }

  const { data, error } = await supabase
    .from("rewards")
    .insert({
      franchise_id: params.franchiseId,
      cafe_id: params.cafeId,
      name,
      description: (params.campaign.description || "").trim(),
      required_visits: requiredVisits,
      expiry_date: params.campaign.expiryDate || "2027-12-31 23:59:59+05:30",
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !data) return { success: false, error: error?.message || "Failed to create campaign." };
  return { success: true, campaign: mapCampaign(data) };
}

export async function saveRewardActivity(params: {
  franchiseId: string;
  cafeId: string;
  rewardId: string;
  activity: Partial<RewardActivity>;
}): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  const payload = {
    franchise_id: params.franchiseId,
    cafe_id: params.cafeId,
    reward_id: params.rewardId,
    visit_number: Math.max(1, Number(params.activity.visitNumber || 1)),
    activity_type: params.activity.activityType || "VISIT_VERIFICATION",
    title: (params.activity.title || "").trim(),
    description: (params.activity.description || "").trim(),
    external_url: params.activity.externalUrl?.trim() || null,
    is_active: params.activity.isActive ?? true,
  };

  if (params.activity.id && UUID_REGEX.test(params.activity.id)) {
    const { error } = await supabase
      .from("reward_activities")
      .update(payload)
      .eq("id", params.activity.id)
      .eq("cafe_id", params.cafeId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  const { error } = await supabase
    .from("reward_activities")
    .upsert(payload, { onConflict: "reward_id,visit_number" });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteRewardActivity(
  activityId: string,
  cafeId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase || !UUID_REGEX.test(activityId)) {
    return { success: false, error: "Invalid activity ID." };
  }

  const { error } = await supabase
    .from("reward_activities")
    .delete()
    .eq("id", activityId)
    .eq("cafe_id", cafeId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchAllRewardRequests(cafeId: string): Promise<RewardVerificationRequest[]> {
  if (!UUID_REGEX.test(cafeId)) return [];
  if (isSpringBackendEnabled) {
    const res = await apiRequest<RewardVerificationRequest[]>(`/cafes/${cafeId}/rewards/requests`);
    if (!res.ok) throw new Error(res.error || "Failed to load reward requests.");
    return res.data || [];
  }
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("reward_verification_requests")
    .select("*")
    .eq("cafe_id", cafeId)
    .order("submitted_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data || []).map(mapRequest);
}

export async function approveRewardRequest(
  requestId: string,
  cafeId?: string
): Promise<{ success: boolean; message?: string }> {
  if (!UUID_REGEX.test(requestId)) {
    return { success: false, message: "Invalid request ID." };
  }
  if (isSpringBackendEnabled && cafeId) {
    const res = await apiRequest<{ success: boolean; error?: string }>(
      `/cafes/${cafeId}/rewards/requests/${requestId}/approve`,
      { method: "POST" }
    );
    return res.ok ? { success: true } : { success: false, message: res.error };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, message: "Invalid request ID." };
  }

  const { data, error } = await supabase.rpc("approve_reward_claim", {
    p_request_id: requestId,
  });

  if (error || !data) {
    return { success: false, message: error?.message || "Failed to approve request." };
  }
  const res = data as { success: boolean; error?: string };
  return { success: res.success, message: res.error };
}

export async function rejectRewardRequest(
  requestId: string,
  reason: string,
  cafeId?: string
): Promise<{ success: boolean; message?: string }> {
  if (!UUID_REGEX.test(requestId)) {
    return { success: false, message: "Invalid request ID." };
  }
  if (isSpringBackendEnabled && cafeId) {
    const res = await apiRequest<{ success: boolean; error?: string }>(
      `/cafes/${cafeId}/rewards/requests/${requestId}/reject`,
      { method: "POST", body: { reason } }
    );
    return res.ok ? { success: true } : { success: false, message: res.error };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, message: "Invalid request ID." };
  }

  const { data, error } = await supabase.rpc("reject_reward_claim", {
    p_request_id: requestId,
    p_reason: reason,
  });

  if (error || !data) {
    return { success: false, message: error?.message || "Failed to reject request." };
  }
  const res = data as { success: boolean; error?: string };
  return { success: res.success, message: res.error };
}

export async function fetchAllCustomerProfiles(cafeId: string): Promise<CustomerRewardState[]> {
  if (!UUID_REGEX.test(cafeId)) return [];
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CustomerRewardState[]>(`/cafes/${cafeId}/rewards/customers`);
    if (!res.ok) throw new Error(res.error || "Failed to load customer loyalty profiles.");
    return res.data || [];
  }
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("customer_rewards")
    .select("*")
    .eq("cafe_id", cafeId)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data || []).map(mapProfile);
}

export async function fetchAdminCustomerRewardDetail(
  cafeId: string,
  phone: string
): Promise<{
  profile: CustomerRewardState | null;
  history: RewardStampHistory[];
}> {
  const cleanPhone = normalizeIndianPhone(phone);
  if (!cleanPhone || !isSupabaseConfigured || !supabase) {
    return { profile: null, history: [] };
  }

  const [{ data: prof }, { data: hist }] = await Promise.all([
    supabase
      .from("customer_rewards")
      .select("*")
      .eq("cafe_id", cafeId)
      .eq("customer_phone", cleanPhone)
      .maybeSingle(),
    supabase
      .from("reward_stamp_history")
      .select("*")
      .eq("cafe_id", cafeId)
      .eq("customer_phone", cleanPhone)
      .order("created_at", { ascending: false }),
  ]);

  return {
    profile: prof ? mapProfile(prof) : null,
    history: (hist || []).map((h: any) => ({
      id: h.id,
      customerPhone: h.customer_phone,
      rewardId: h.reward_id,
      orderId: h.order_id || undefined,
      requestId: h.request_id || undefined,
      visitNumber: Number(h.visit_number),
      stampNumber: Number(h.stamp_number),
      cycleNumber: Number(h.cycle_number),
      action: h.action,
      approvedBy: h.approved_by || undefined,
      createdAt: h.created_at,
    })),
  };
}

export async function redeemReward(
  customerRewardId: string,
  cafeId?: string,
  customerPhone?: string
): Promise<{
  success: boolean;
  nextCycle?: number;
  message?: string;
}> {
  if (isSpringBackendEnabled && cafeId && customerPhone) {
    const cleanPhone = normalizeIndianPhone(customerPhone);
    const res = await apiRequest<{ success: boolean; nextCycle?: number; error?: string }>(
      `/cafes/${cafeId}/rewards/customers/${cleanPhone}/redeem`,
      { method: "POST" }
    );
    if (!res.ok || !res.data) return { success: false, message: res.error || "Failed to redeem reward." };
    return { success: res.data.success, nextCycle: res.data.nextCycle, message: res.data.error };
  }
  if (!isSupabaseConfigured || !supabase || !UUID_REGEX.test(customerRewardId)) {
    return { success: false, message: "Invalid customer reward record." };
  }

  const { data, error } = await supabase.rpc("redeem_customer_reward", {
    p_customer_reward_id: customerRewardId,
  });

  if (error || !data) {
    return { success: false, message: error?.message || "Failed to redeem reward." };
  }
  const res = data as { success: boolean; nextCycle?: number; error?: string };
  return { success: res.success, nextCycle: res.nextCycle, message: res.error };
}

export async function saveCustomerRewardProfile(params: {
  franchiseId: string;
  cafeId: string;
  rewardId: string;
  profile: Partial<CustomerRewardState> & { customerPhone: string };
}): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  const cleanPhone = normalizeIndianPhone(params.profile.customerPhone);
  if (!cleanPhone) {
    return { success: false, error: "Please enter a valid 10-digit Indian mobile number." };
  }

  const payload = {
    franchise_id: params.franchiseId,
    cafe_id: params.cafeId,
    reward_id: params.rewardId,
    customer_phone: cleanPhone,
    customer_name: (params.profile.customerName || "").trim(),
    current_visit_count: Math.max(0, Number(params.profile.currentVisitCount ?? 0)),
    current_stamp_count: Math.max(0, Number(params.profile.currentStampCount ?? 0)),
    cycle_number: Math.max(1, Number(params.profile.cycleNumber ?? 1)),
    status: params.profile.status || "ACTIVE",
  };

  if (params.profile.id && UUID_REGEX.test(params.profile.id)) {
    const { error } = await supabase
      .from("customer_rewards")
      .update(payload)
      .eq("id", params.profile.id)
      .eq("cafe_id", params.cafeId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  const { error } = await supabase
    .from("customer_rewards")
    .upsert(payload, { onConflict: "cafe_id,customer_phone" });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteCustomerRewardProfile(
  profileId: string,
  cafeId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase || !UUID_REGEX.test(profileId)) {
    return { success: false, error: "Invalid profile ID." };
  }

  const { error } = await supabase
    .from("customer_rewards")
    .delete()
    .eq("id", profileId)
    .eq("cafe_id", cafeId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteRewardRequest(
  requestId: string,
  cafeId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase || !UUID_REGEX.test(requestId)) {
    return { success: false, error: "Invalid request ID." };
  }

  const { error } = await supabase
    .from("reward_verification_requests")
    .delete()
    .eq("id", requestId)
    .eq("cafe_id", cafeId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}
