import { supabase, isSupabaseConfigured } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type { CartLine, OrderDetails, OrderStatus } from "../types";
import type { ResolvedCustomerContext } from "../types/saas";
import { normalizeIndianPhone } from "../utils/orderUtils";

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  "New",
  "Accepted",
  "Preparing",
  "Ready",
  "Completed",
  "Cancelled",
]);

function formatOrderTime(createdAt?: string): string {
  if (!createdAt) {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const d = new Date(createdAt);
  if (isNaN(d.getTime())) return createdAt;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export const ORDER_ITEMS_CHUNK_SIZE = 100;

export function chunkIds<T>(ids: T[], chunkSize = ORDER_ITEMS_CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    chunks.push(ids.slice(i, i + chunkSize));
  }
  return chunks;
}

export function mapDbOrderToOrderDetails(dbOrder: any, lineItems: any[] = []): OrderDetails {
  return {
    id: dbOrder.id,
    cafeId: dbOrder.cafe_id,
    orderId: dbOrder.order_number,
    tableId: dbOrder.table_id,
    tableNumber: Number(dbOrder.table_number_snapshot ?? dbOrder.table_number ?? 0),
    tableName: dbOrder.table_name_snapshot || undefined,
    customer: {
      name: dbOrder.customer_name,
      phone: dbOrder.customer_phone,
    },
    lines: lineItems.map((i: any) => ({
      item: {
        id: i.menu_item_id || i.id,
        categoryId: "",
        name: i.item_name,
        description: "",
        price: Number(i.unit_price),
        isVeg: Boolean(i.is_veg_snapshot ?? true),
        isAvailable: true,
      },
      quantity: Number(i.quantity),
      lineTotal: Number(i.subtotal),
    })),
    subtotal: Number(dbOrder.subtotal ?? dbOrder.total_amount),
    totalAmount: Number(dbOrder.total_amount),
    orderTime: formatOrderTime(dbOrder.created_at),
    createdAt: dbOrder.created_at,
    status: (dbOrder.status || "New") as OrderStatus,
    notes: dbOrder.notes || undefined,
  };
}

function trackingStorageKey(cafePublicCode: string): string {
  return `vishyani_tracking_token_${cafePublicCode.toLowerCase()}`;
}

function saveTrackingToken(cafePublicCode: string, token?: string) {
  if (!token) return;
  try {
    sessionStorage.setItem(trackingStorageKey(cafePublicCode), token);
  } catch {
    // ignore storage errors
  }
}

function getTrackingToken(cafePublicCode: string): string | null {
  try {
    return sessionStorage.getItem(trackingStorageKey(cafePublicCode));
  } catch {
    return null;
  }
}

/**
 * Resolves cafe branding, settings, active table, categories, and menu items
 * strictly from the QR token and cafe public code via Spring Boot or Supabase RPC.
 */
export async function resolveQrMenuContext(
  cafePublicCode: string,
  tableToken: string
): Promise<ResolvedCustomerContext> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<ResolvedCustomerContext>(
      `/public/qr/${encodeURIComponent(cafePublicCode)}/${encodeURIComponent(tableToken)}`,
      { auth: false }
    );
    if (!res.ok || !res.data) {
      return {
        valid: false,
        reason: res.error || "Unable to verify table QR code.",
        cafePublicCode,
        tableToken,
      };
    }
    return { ...res.data, cafePublicCode, tableToken };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      valid: false,
      reason: "Database connection is not configured.",
      cafePublicCode,
      tableToken,
    };
  }

  const { data, error } = await supabase.rpc("resolve_qr_menu_context", {
    p_cafe_public_code: cafePublicCode,
    p_table_token: tableToken,
  });

  if (error || !data) {
    return {
      valid: false,
      reason: error?.message || "Unable to verify table QR code.",
      cafePublicCode,
      tableToken,
    };
  }

  const res = data as ResolvedCustomerContext;
  return {
    ...res,
    cafePublicCode,
    tableToken,
  };
}

/**
 * Places an order via transactional server-side RPC create_order().
 * Prices, subtotals, totals, and order number are calculated strictly on the server.
 * Never returns false-positive success if server persistence fails.
 */
export async function createCustomerOrder(params: {
  cafePublicCode: string;
  tableToken: string;
  customerName: string;
  customerPhone: string;
  lines: CartLine[];
  notes?: string;
}): Promise<{ success: boolean; order?: OrderDetails; trackingToken?: string; error?: string }> {
  const cleanPhone = normalizeIndianPhone(params.customerPhone);
  if (!cleanPhone) {
    return { success: false, error: "Please enter a valid 10-digit Indian mobile number." };
  }

  const itemsPayload = params.lines.map((l) => ({
    menuItemId: l.item.id,
    quantity: l.quantity,
  }));

  if (isSpringBackendEnabled) {
    const res = await apiRequest<{
      success: boolean;
      order?: any;
      trackingToken?: string;
      error?: string;
    }>(
      `/public/qr/${encodeURIComponent(params.cafePublicCode)}/${encodeURIComponent(params.tableToken)}/orders`,
      {
        method: "POST",
        auth: false,
        body: {
          customerName: params.customerName.trim(),
          customerPhone: cleanPhone,
          notes: params.notes || undefined,
          items: itemsPayload,
        },
      }
    );
    if (!res.ok || !res.data?.success || !res.data.order) {
      return { success: false, error: res.error || res.data?.error || "Failed to place order." };
    }
    saveTrackingToken(params.cafePublicCode, res.data.trackingToken);
    const srv = res.data.order;
    const order: OrderDetails = {
      id: srv.id,
      orderId: srv.orderNumber,
      tableNumber: Number(srv.tableNumber),
      tableName: srv.tableName || undefined,
      customer: { name: srv.customerName, phone: srv.customerPhone },
      lines: (srv.items || []).map((l: any) => ({
        item: {
          id: l.menuItemId || l.id,
          categoryId: "",
          name: l.itemName,
          description: "",
          price: Number(l.unitPrice),
          isVeg: Boolean(l.isVeg ?? true),
          isAvailable: true,
        },
        quantity: Number(l.quantity),
        lineTotal: Number(l.subtotal),
      })),
      subtotal: Number(srv.subtotal),
      totalAmount: Number(srv.totalAmount),
      orderTime: formatOrderTime(srv.createdAt),
      createdAt: srv.createdAt,
      status: srv.status as OrderStatus,
      notes: srv.notes || params.notes || undefined,
    };
    return { success: true, order, trackingToken: res.data.trackingToken };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Server connection unavailable. Please ask cafe staff for assistance." };
  }

  const { data, error } = await supabase.rpc("create_order", {
    p_cafe_public_code: params.cafePublicCode,
    p_table_token: params.tableToken,
    p_customer_name: params.customerName.trim(),
    p_customer_phone: cleanPhone,
    p_items: itemsPayload,
    p_notes: params.notes || null,
  });

  if (error || !data) {
    return {
      success: false,
      error: error?.message || "Failed to place order on server. Please try again.",
    };
  }

  const res = data as { success: boolean; order?: any; error?: string };
  if (!res.success || !res.order) {
    return { success: false, error: res.error || "Order could not be placed." };
  }

  const srv = res.order;
  const order: OrderDetails = {
    id: srv.id,
    orderId: srv.orderId,
    tableNumber: Number(srv.tableNumber),
    customer: srv.customer,
    lines: (srv.lines || []).map((l: any) => ({
      item: {
        id: l.menu_item_id,
        categoryId: "",
        name: l.item_name,
        description: "",
        price: Number(l.unit_price),
        isVeg: Boolean(l.is_veg ?? true),
        isAvailable: true,
      },
      quantity: Number(l.quantity),
      lineTotal: Number(l.subtotal),
    })),
    subtotal: Number(srv.subtotal),
    totalAmount: Number(srv.totalAmount),
    orderTime: formatOrderTime(srv.createdAt),
    createdAt: srv.createdAt,
    status: srv.status as OrderStatus,
    notes: srv.notes || params.notes || undefined,
  };

  return { success: true, order };
}

/**
 * Fetches orders for a specific customer phone within the scanned cafe context via RPC.
 */
export async function fetchCustomerOrders(
  cafePublicCode: string,
  tableToken: string,
  phone: string,
  orderNumber?: string
): Promise<OrderDetails[]> {
  if (isSpringBackendEnabled) {
    const token = getTrackingToken(cafePublicCode);
    if (!token && !orderNumber) return [];
    const qs = orderNumber ? `?orderNumber=${encodeURIComponent(orderNumber)}` : "";
    const res = await apiRequest<any[]>(
      `/public/qr/${encodeURIComponent(cafePublicCode)}/${encodeURIComponent(tableToken)}/orders${qs}`,
      {
        auth: false,
        headers: token ? { "X-Tracking-Token": token } : undefined,
      }
    );
    if (!res.ok || !Array.isArray(res.data)) return [];
    return res.data.map((srv) => ({
      id: srv.id,
      orderId: srv.orderNumber,
      tableNumber: Number(srv.tableNumber),
      tableName: srv.tableName || undefined,
      customer: { name: srv.customerName, phone: srv.customerPhone },
      lines: (srv.items || []).map((l: any) => ({
        item: {
          id: l.menuItemId || l.id,
          categoryId: "",
          name: l.itemName,
          description: "",
          price: Number(l.unitPrice),
          isVeg: Boolean(l.isVeg ?? true),
          isAvailable: true,
        },
        quantity: Number(l.quantity),
        lineTotal: Number(l.subtotal),
      })),
      subtotal: Number(srv.subtotal),
      totalAmount: Number(srv.totalAmount),
      orderTime: formatOrderTime(srv.createdAt),
      createdAt: srv.createdAt,
      status: srv.status as OrderStatus,
    }));
  }

  const cleanPhone = normalizeIndianPhone(phone);
  if (!cleanPhone || !isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase.rpc("get_customer_orders", {
    p_cafe_public_code: cafePublicCode,
    p_table_token: tableToken,
    p_customer_phone: cleanPhone,
  });

  if (error || !data?.success) {
    return [];
  }

  return ((data.orders as any[]) || []).map((o) => ({
    ...o,
    orderTime: formatOrderTime(o.createdAt),
  }));
}

/**
 * Fetches orders strictly scoped to a single cafe_id.
 * Pure read operation: never mutates cafe_tables (PostgreSQL triggers handle table occupancy).
 */
export async function fetchCafeOrders(
  cafeId: string,
  options?: { sinceIso?: string; limit?: number }
): Promise<OrderDetails[]> {
  if (!isSupabaseConfigured || !supabase || !cafeId) {
    return [];
  }

  let query = supabase
    .from("orders")
    .select("*")
    .eq("cafe_id", cafeId)
    .order("created_at", { ascending: false });

  if (options?.sinceIso) {
    query = query.gte("created_at", options.sinceIso);
  }
  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data: dbOrders, error: orderErr } = await query;
  if (orderErr || !dbOrders) {
    throw new Error(orderErr?.message || "Failed to fetch cafe orders.");
  }

  if (dbOrders.length === 0) return [];

  const orderIds = dbOrders.map((o: any) => o.id);
  const itemsByOrderId = new Map<string, any[]>();
  for (const idChunk of chunkIds(orderIds)) {
    const { data: dbItems, error: itemsErr } = await supabase
      .from("order_items")
      .select("*")
      .eq("cafe_id", cafeId)
      .in("order_id", idChunk);

    if (itemsErr) {
      throw new Error(itemsErr.message || "Failed to fetch order line items.");
    }

    for (const item of dbItems || []) {
      const list = itemsByOrderId.get(item.order_id) || [];
      list.push(item);
      itemsByOrderId.set(item.order_id, list);
    }
  }

  return dbOrders.map((o: any) => mapDbOrderToOrderDetails(o, itemsByOrderId.get(o.id) || []));
}

/**
 * Updates an order's status via transactional SECURITY DEFINER RPC.
 */
export async function updateOrderStatus(
  orderUuid: string,
  status: OrderStatus,
  cafeId?: string
): Promise<{ success: boolean; error?: string }> {
  if (!VALID_ORDER_STATUSES.has(status)) {
    return { success: false, error: `Invalid order status: ${status}` };
  }
  if (isSpringBackendEnabled && cafeId) {
    const res = await apiRequest<unknown>(`/cafes/${cafeId}/orders/${orderUuid}/status`, {
      method: "PATCH",
      body: { status },
    });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  const { data, error } = await supabase.rpc("update_order_status", {
    p_order_id: orderUuid,
    p_new_status: status,
  });

  if (error) {
    return { success: false, error: error.message };
  }
  return (data as { success: boolean; error?: string }) || { success: false, error: "Update failed." };
}

/**
 * Deletes a single order (Cafe Admin only, enforced by RLS).
 * Historical sales preservation is preferred; use status = 'Cancelled' whenever possible.
 */
export async function deleteOrder(orderUuid: string, cafeId: string): Promise<{ success: boolean; error?: string }> {
  if (isSpringBackendEnabled) {
    const res = await apiRequest<void>(`/cafes/${cafeId}/orders/${orderUuid}`, { method: "DELETE" });
    return res.ok ? { success: true } : { success: false, error: res.error };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Database connection unavailable." };
  }

  const { error } = await supabase
    .from("orders")
    .delete()
    .eq("id", orderUuid)
    .eq("cafe_id", cafeId);

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}
