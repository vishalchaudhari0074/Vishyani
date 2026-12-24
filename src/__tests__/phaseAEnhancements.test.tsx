import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const { inSpy, fromMock, updateSpy, eqSpy, ordersQuery } = vi.hoisted(() => {
  const inSpy = vi.fn();
  const updateSpy = vi.fn();
  const eqSpy = vi.fn();

  const ordersQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn(),
  };

  const itemsQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    in: inSpy,
  };

  const notifListQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({
      data: [
        {
          id: "n1",
          type: "NEW_ORDER",
          title: "New Order",
          message: "Table 2 ordered",
          metadata: { order_number: "SC-20261225-1001" },
          is_read: false,
          created_at: "2026-12-25T10:00:00Z",
        },
      ],
      error: null,
    }),
  };

  const notifCountQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
  };

  const notifUpdateChain = {
    eq: eqSpy,
  };
  eqSpy.mockImplementation(() => notifUpdateChain);
  updateSpy.mockReturnValue(notifUpdateChain);

  const fromMock = vi.fn((table: string) => {
    if (table === "orders") return ordersQuery;
    if (table === "order_items") return itemsQuery;
    if (table === "notifications") {
      return {
        select: (_cols: string, opts?: { head?: boolean }) =>
          opts?.head ? notifCountQuery : notifListQuery,
        update: updateSpy,
      };
    }
    return ordersQuery;
  });

  return { inSpy, fromMock, updateSpy, eqSpy, ordersQuery, notifCountQuery };
});

vi.mock("../services/supabaseClient", () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: fromMock,
  },
}));

vi.mock("../services/apiClient", () => ({
  isSpringBackendEnabled: false,
  apiRequest: vi.fn(),
}));

import { chunkIds, fetchCafeOrders } from "../services/orderService";
import {
  fetchPersistentNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService";
import { OrderReviewModal } from "../components/OrderReviewModal";
import { OrderDetailsModal } from "../components/admin/OrderDetailsModal";

describe("Phase A — Chunking, Order Notes & Persistent Notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("chunks 250 order IDs into 3 batches of 100/100/50 and queries order_items safely", async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `ord-${i}`);
    const chunks = chunkIds(ids);
    expect(chunks.map((c) => c.length)).toEqual([100, 100, 50]);

    const fakeOrders = ids.map((id, i) => ({
      id,
      cafe_id: "cafe-1",
      order_number: `SC-20261225-${1000 + i}`,
      table_number_snapshot: 1,
      customer_name: "Guest",
      customer_phone: "9876543210",
      subtotal: 100,
      total_amount: 100,
      status: "New",
      notes: i === 0 ? "No sugar" : null,
      created_at: "2026-12-25T10:00:00Z",
    }));

    ordersQuery.order.mockResolvedValueOnce({
      data: fakeOrders,
      error: null,
    });
    inSpy.mockResolvedValue({ data: [], error: null });

    const res = await fetchCafeOrders("cafe-1");
    expect(res).toHaveLength(250);
    expect(res[0].notes).toBe("No sugar");
    expect(inSpy).toHaveBeenCalledTimes(3);
    expect(inSpy.mock.calls[0][1]).toHaveLength(100);
    expect(inSpy.mock.calls[1][1]).toHaveLength(100);
    expect(inSpy.mock.calls[2][1]).toHaveLength(50);
  });

  it("renders optional Order Notes textarea with character count inside OrderReviewModal", () => {
    const onNotesChange = vi.fn();
    render(
      <OrderReviewModal
        tableNumber={4}
        customer={{ name: "Aarav", phone: "9876543210" }}
        lines={[
          {
            item: {
              id: "i1",
              categoryId: "c1",
              name: "Latte",
              description: "",
              price: 150,
              isVeg: true,
              isAvailable: true,
            },
            quantity: 1,
            lineTotal: 150,
          },
        ]}
        subtotal={150}
        totalAmount={150}
        notes="Less ice"
        onNotesChange={onNotesChange}
        onConfirmSendWhatsApp={() => {}}
        onEditOrder={() => {}}
        onEditCustomer={() => {}}
      />
    );

    const textarea = screen.getByLabelText(/Special Instructions/i) as HTMLTextAreaElement;
    expect(textarea.maxLength).toBe(250);
    expect(screen.getByText("8/250")).toBeInTheDocument();

    fireEvent.change(textarea, { target: { value: "Extra hot, oat milk" } });
    expect(onNotesChange).toHaveBeenCalledWith("Extra hot, oat milk");
  });

  it("displays special instructions inside kitchen OrderDetailsModal only when notes exist", () => {
    const baseOrder = {
      id: "o1",
      orderId: "SC-20261225-1001",
      tableNumber: 2,
      customer: { name: "Riya", phone: "9876543210" },
      lines: [],
      subtotal: 200,
      totalAmount: 200,
      orderTime: "10:00 AM",
      status: "New" as const,
    };

    const { rerender } = render(
      <OrderDetailsModal
        order={{ ...baseOrder, notes: "No onions please" }}
        onUpdateStatus={() => {}}
        onClose={() => {}}
      />
    );
    expect(screen.getByText(/Special Instructions/i)).toBeInTheDocument();
    expect(screen.getByText("No onions please")).toBeInTheDocument();

    rerender(
      <OrderDetailsModal
        order={baseOrder}
        onUpdateStatus={() => {}}
        onClose={() => {}}
      />
    );
    expect(screen.queryByText(/Special Instructions/i)).not.toBeInTheDocument();
  });

  it("reads and marks persistent notifications read in Supabase mode", async () => {
    const origEq = eqSpy.getMockImplementation();
    const res = await fetchPersistentNotifications("cafe-1", 20);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].id).toBe("n1");
    expect(res.items[0].isRead).toBe(false);

    eqSpy.mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ error: null }) });
    expect(await markNotificationRead("cafe-1", "n1")).toBe(true);
    expect(updateSpy).toHaveBeenCalledWith({ is_read: true });

    eqSpy.mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ error: null }) });
    expect(await markAllNotificationsRead("cafe-1")).toBe(true);
    if (origEq) eqSpy.mockImplementation(origEq);
  });
});
