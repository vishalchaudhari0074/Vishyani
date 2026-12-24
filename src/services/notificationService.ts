import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import { supabase, isSupabaseConfigured } from "./supabaseClient";

export interface PersistentNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsPayload {
  unreadCount: number;
  items: PersistentNotification[];
}

function mapSupabaseRow(row: any): PersistentNotification {
  return {
    id: row.id,
    type: row.type || "INFO",
    title: row.title || "",
    message: row.message || "",
    metadata: (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, unknown>,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

export async function fetchPersistentNotifications(
  cafeId: string,
  limit = 50
): Promise<NotificationsPayload> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);

  if (isSpringBackendEnabled) {
    const res = await apiRequest<NotificationsPayload>(`/cafes/${cafeId}/notifications?limit=${safeLimit}`);
    if (!res.ok || !res.data) throw new Error(res.error || "Failed to load notifications.");
    return res.data;
  }

  if (!isSupabaseConfigured || !supabase || !cafeId) {
    return { unreadCount: 0, items: [] };
  }

  const [{ data, error }, { count, error: countErr }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, message, metadata, is_read, created_at")
      .eq("cafe_id", cafeId)
      .order("created_at", { ascending: false })
      .limit(safeLimit),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("cafe_id", cafeId)
      .eq("is_read", false),
  ]);

  if (error) {
    throw new Error(error.message || "Failed to fetch notifications.");
  }

  const items = (data || []).map(mapSupabaseRow);
  const unreadCount = countErr ? items.filter((n) => !n.isRead).length : count ?? 0;
  return { unreadCount, items };
}

export async function markNotificationRead(cafeId: string, notificationId: string): Promise<boolean> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<PersistentNotification>(
      `/cafes/${cafeId}/notifications/${notificationId}/read`,
      { method: "PATCH" }
    );
    return res.ok;
  }

  if (!isSupabaseConfigured || !supabase || !cafeId || !notificationId) {
    return false;
  }

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", notificationId)
    .eq("cafe_id", cafeId);

  return !error;
}

export async function markAllNotificationsRead(cafeId: string): Promise<boolean> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<{ success: boolean }>(`/cafes/${cafeId}/notifications/read-all`, {
      method: "POST",
    });
    return res.ok;
  }

  if (!isSupabaseConfigured || !supabase || !cafeId) {
    return false;
  }

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("cafe_id", cafeId)
    .eq("is_read", false);

  return !error;
}
