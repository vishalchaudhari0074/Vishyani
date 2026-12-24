import { supabase } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type { CafeTableWithQR } from "../types/saas";

function requireClient() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function fetchCafeTablesWithQR(cafeId: string): Promise<CafeTableWithQR[]> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<CafeTableWithQR[]>(`/cafes/${cafeId}/tables`);
    if (!res.ok) throw new Error(res.error || "Failed to load tables.");
    return res.data || [];
  }
  const sb = requireClient();

  const [{ data: tables, error: tblErr }, { data: qrs, error: qrErr }, { data: activeOrders }] =
    await Promise.all([
      sb
        .from("cafe_tables")
        .select("*")
        .eq("cafe_id", cafeId)
        .is("archived_at", null)
        .order("table_number", { ascending: true }),
      sb
        .from("qr_codes")
        .select("*")
        .eq("cafe_id", cafeId)
        .eq("is_active", true)
        .is("revoked_at", null),
      sb
        .from("orders")
        .select("table_id")
        .eq("cafe_id", cafeId)
        .in("status", ["New", "Accepted", "Preparing", "Ready"]),
    ]);

  if (tblErr) throw new Error(tblErr.message);
  if (qrErr) throw new Error(qrErr.message);

  const qrByTable = new Map<string, any>();
  for (const q of qrs || []) {
    qrByTable.set(q.table_id, q);
  }

  const orderCountByTable = new Map<string, number>();
  for (const o of activeOrders || []) {
    if (o.table_id) {
      orderCountByTable.set(o.table_id, (orderCountByTable.get(o.table_id) || 0) + 1);
    }
  }

  return (tables || []).map((t: any) => {
    const q = qrByTable.get(t.id);
    return {
      ...t,
      active_qr: q
        ? {
            id: q.id,
            qr_token: q.qr_token,
            version: q.version,
            created_at: q.created_at,
          }
        : null,
      active_orders_count: orderCountByTable.get(t.id) || 0,
    };
  });
}

export async function createDynamicCafeTable(params: {
  cafeId: string;
  tableNumber: number;
  tableName?: string;
  capacity?: number;
}): Promise<{ success: boolean; tableId?: string; qrToken?: string; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<{ success: boolean; tableId?: string; qrToken?: string; error?: string }>(
      `/cafes/${params.cafeId}/tables`,
      {
        method: "POST",
        body: {
          table_number: params.tableNumber,
          table_name: params.tableName || "",
          capacity: params.capacity || 4,
        },
      }
    );
    if (!res.ok || !res.data) return { success: false, error: res.error || "Failed to create table." };
    return res.data;
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("create_cafe_table", {
    p_cafe_id: params.cafeId,
    p_table_number: params.tableNumber,
    p_table_name: params.tableName || "",
    p_capacity: params.capacity || 4,
  });

  if (error) return { success: false, error: error.message };
  return data as { success: boolean; tableId?: string; qrToken?: string; error?: string };
}

export async function updateCafeTable(params: {
  tableId: string;
  cafeId: string;
  tableNumber: number;
  tableName: string;
  capacity: number;
  isActive: boolean;
}): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<void>(`/cafes/${params.cafeId}/tables/${params.tableId}`, {
      method: "PUT",
      body: {
        table_number: params.tableNumber,
        table_name: params.tableName.trim(),
        capacity: params.capacity,
        is_active: params.isActive,
      },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const nextStatus = params.isActive ? "Available" : "Inactive";
  let effectiveStatus = nextStatus;
  if (params.isActive) {
    const { count } = await sb
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("table_id", params.tableId)
      .in("status", ["New", "Accepted", "Preparing", "Ready"]);
    if ((count ?? 0) > 0) effectiveStatus = "Occupied";
  }

  const { error } = await sb
    .from("cafe_tables")
    .update({
      table_number: params.tableNumber,
      table_name: params.tableName.trim(),
      capacity: params.capacity,
      is_active: params.isActive,
      status: effectiveStatus,
    })
    .eq("id", params.tableId)
    .eq("cafe_id", params.cafeId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function archiveCafeTable(
  tableId: string,
  force = false,
  cafeId?: string
): Promise<{
  success: boolean;
  requiresConfirmation?: boolean;
  activeOrderCount?: number;
  error?: string;
}> {
  if (isSpringBackendEnabled && cafeId) {
    const res = await apiRequest<{
      success: boolean;
      requiresConfirmation?: boolean;
      activeOrderCount?: number;
      error?: string;
    }>(`/cafes/${cafeId}/tables/${tableId}?force=${force ? "true" : "false"}`, {
      method: "DELETE",
    });
    if (!res.ok || !res.data) {
      return { success: false, error: res.error || "Failed to archive table." };
    }
    return res.data;
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("archive_cafe_table", {
    p_table_id: tableId,
    p_force: force,
  });
  if (error) return { success: false, error: error.message };
  return data as {
    success: boolean;
    requiresConfirmation?: boolean;
    activeOrderCount?: number;
    error?: string;
  };
}

export async function regenerateTableQR(
  tableId: string,
  cafeId?: string
): Promise<{ success: boolean; qrId?: string; qrToken?: string; version?: number; error?: string }> {
  if (isSpringBackendEnabled && cafeId) {
    const res = await apiRequest<{ success: boolean; qrId?: string; qrToken?: string; version?: number; error?: string }>(
      `/cafes/${cafeId}/tables/${tableId}/qr/regenerate`,
      { method: "POST" }
    );
    if (!res.ok || !res.data) {
      return { success: false, error: res.error || "Failed to regenerate QR code." };
    }
    return res.data;
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("regenerate_table_qr", {
    p_table_id: tableId,
  });
  if (error) return { success: false, error: error.message };
  return data as { success: boolean; qrId?: string; qrToken?: string; version?: number; error?: string };
}

export async function revokeTableQR(qrId: string, cafeId?: string): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled && cafeId) {
    const res = await apiRequest<void>(`/cafes/${cafeId}/tables/qr/${qrId}`, { method: "DELETE" });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  const sb = requireClient();
  const { data, error } = await sb.rpc("revoke_table_qr", { p_qr_id: qrId });
  if (error) return { success: false, error: error.message };
  return data as { success: boolean; error?: string };
}
