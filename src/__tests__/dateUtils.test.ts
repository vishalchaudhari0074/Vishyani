import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getTodayDateString,
  getYesterdayDateString,
  getOrderDateString,
  formatFriendlyDate,
} from "../utils/dateUtils";
import type { OrderDetails } from "../types";

describe("dateUtils", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("computes local today and yesterday date strings accurately", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 0, 15, 0)); // Dec 7, 2026 00:15 local
    expect(getTodayDateString()).toBe("2026-12-07");
    expect(getYesterdayDateString()).toBe("2026-12-06");
  });

  it("extracts local date from createdAt and SC-YYYYMMDD orderId fallback", () => {
    const orderWithIdOnly: OrderDetails = {
      orderId: "SC-20261205-1001",
      tableNumber: 1,
      customer: { name: "Test", phone: "9876543210" },
      lines: [],
      subtotal: 100,
      totalAmount: 100,
      orderTime: "10:00 AM",
    };
    expect(getOrderDateString(orderWithIdOnly)).toBe("2026-12-05");
    expect(formatFriendlyDate("2026-12-05")).toContain("2026");
  });
});
