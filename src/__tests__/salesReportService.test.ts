import { describe, it, expect, vi, beforeEach } from "vitest";
import { sanitizeFormulaInput, formatCurrency, formatPdfCurrency, fetchSalesReportData } from "../services/salesReportService";

const mockOrders = [
  {
    id: "ord-1",
    cafe_id: "cafe-a1",
    order_number: "SC-20261206-1001",
    table_number_snapshot: 2,
    customer_name: "Priya",
    customer_phone: "9876543210",
    subtotal: 200,
    total_amount: 200,
    status: "Completed",
    created_at: "2026-12-06T10:00:00.000Z",
  },
  {
    id: "ord-2",
    cafe_id: "cafe-a1",
    order_number: "SC-20261206-1002",
    table_number_snapshot: 3,
    customer_name: "Cancelled Guest",
    customer_phone: "9876543211",
    subtotal: 500,
    total_amount: 500,
    status: "Cancelled",
    created_at: "2026-12-06T11:00:00.000Z",
  },
];

const mockOrderItems = [
  { id: "oi-1", order_id: "ord-1", menu_item_id: "m-1", item_name: "Burger", unit_price: 100, quantity: 2, subtotal: 200 },
  { id: "oi-2", order_id: "ord-2", menu_item_id: "m-2", item_name: "Pasta", unit_price: 250, quantity: 2, subtotal: 500 },
];

const eqSpy = vi.fn();

vi.mock("../services/supabaseClient", () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: (table: string) => {
      const chain: any = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          eqSpy(table, col, val);
          return chain;
        },
        gte: () => chain,
        lt: () => chain,
        in: () => Promise.resolve({ data: table === "order_items" ? mockOrderItems : [], error: null }),
        order: () => Promise.resolve({ data: table === "orders" ? mockOrders : [], error: null }),
      };
      return chain;
    },
  },
}));

describe("salesReportService", () => {
  beforeEach(() => {
    eqSpy.mockClear();
  });

  it("sanitizes formula injection prefixes including menu item strings", () => {
    expect(sanitizeFormulaInput("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(sanitizeFormulaInput("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(sanitizeFormulaInput("-100")).toBe("'-100");
    expect(sanitizeFormulaInput("@SUM")).toBe("'@SUM");
    expect(sanitizeFormulaInput("Veg Burger")).toBe("Veg Burger");
  });

  it("formats INR currencies for UI and PDF cleanly", () => {
    expect(formatCurrency(1250, "₹")).toContain("1,250.00");
    expect(formatPdfCurrency(1250)).toBe("Rs. 1,250.00");
  });

  it("scopes report queries to cafe_id and excludes Cancelled orders from Net Sales", async () => {
    const { rows, summary } = await fetchSalesReportData("cafe-a1", "Suto Dharampeth", "₹", {
      mode: "single",
      singleDate: "2026-12-06",
      fromDate: "2026-12-06",
      toDate: "2026-12-06",
    });

    expect(eqSpy).toHaveBeenCalledWith("orders", "cafe_id", "cafe-a1");
    expect(eqSpy).toHaveBeenCalledWith("order_items", "cafe_id", "cafe-a1");
    expect(rows).toHaveLength(2);
    expect(summary.grossSales).toBe(700);
    expect(summary.totalSales).toBe(200);
    expect(summary.eligibleOrders).toBe(1);
    expect(summary.cancelledOrders).toBe(1);
    expect(summary.totalItemsSold).toBe(2);
  });
});
