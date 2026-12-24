import { apiRequest, isSpringBackendEnabled } from "./apiClient";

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

export async function fetchPersistentNotifications(
  cafeId: string,
  limit = 50
): Promise<NotificationsPayload> {
  if (!isSpringBackendEnabled) {
    return { unreadCount: 0, items: [] };
  }
  const res = await apiRequest<NotificationsPayload>(`/cafes/${cafeId}/notifications?limit=${limit}`);
  if (!res.ok || !res.data) throw new Error(res.error || "Failed to load notifications.");
  return res.data;
}

export async function markNotificationRead(cafeId: string, notificationId: string): Promise<boolean> {
  if (!isSpringBackendEnabled) return false;
  const res = await apiRequest<PersistentNotification>(
    `/cafes/${cafeId}/notifications/${notificationId}/read`,
    { method: "PATCH" }
  );
  return res.ok;
}

export async function markAllNotificationsRead(cafeId: string): Promise<boolean> {
  if (!isSpringBackendEnabled) return false;
  const res = await apiRequest<{ success: boolean }>(`/cafes/${cafeId}/notifications/read-all`, {
    method: "POST",
  });
  return res.ok;
}
