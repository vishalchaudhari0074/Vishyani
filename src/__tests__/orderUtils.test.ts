import { describe, it, expect, vi, afterEach } from "vitest";
import {
  normalizeIndianPhone,
  isValidIndianPhone,
  isValidCustomerName,
  generateOrderId,
  formatWhatsAppOrderMessage,
  getWhatsAppUrl,
} from "../utils/orderUtils";
import type { OrderDetails } from "../types";

describe("orderUtils", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("normalizes and validates 10-digit Indian mobile numbers", () => {
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("9876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("9876543210");
    expect(normalizeIndianPhone("09876543210")).toBe("9876543210");
    expect(isValidIndianPhone("6000000001")).toBe(true);
    expect(isValidIndianPhone("5876543210")).toBe(false);
    expect(isValidIndianPhone("1111111111")).toBe(false);
    expect(isValidIndianPhone("98765")).toBe(false);
  });

  it("rejects XSS tags and invalid customer names", () => {
    expect(isValidCustomerName("Rahul Sharma")).toBe(true);
    expect(isValidCustomerName("A")).toBe(false);
    expect(isValidCustomerName("12345")).toBe(false);
    expect(isValidCustomerName("<script>alert(1)</script>")).toBe(false);
  });

  it("uses local calendar date rather than UTC in generateOrderId()", () => {
    vi.useFakeTimers();
    // Local 2026-12-07 00:15:00
    vi.setSystemTime(new Date(2026, 11, 7, 0, 15, 0));
    const id = generateOrderId();
    expect(id.startsWith("SC-20261207-")).toBe(true);
  });

  it("formats per-cafe WhatsApp messages and URLs without hardcoded overrides", () => {
    const order: OrderDetails = {
      orderId: "SC-20261207-1234",
      tableNumber: 4,
      customer: { name: "Aarav", phone: "9876543210" },
      lines: [
        {
          item: {
            id: "1",
            categoryId: "c1",
            name: "Thick Cold Coffee",
            description: "",
            price: 89,
            isVeg: true,
            isAvailable: true,
          },
          quantity: 2,
          lineTotal: 178,
        },
      ],
      subtotal: 178,
      totalAmount: 178,
      orderTime: "12:15 PM",
    };

    const msg = formatWhatsAppOrderMessage(order, "Urban Brew", "₹");
    expect(msg).toContain("URBAN BREW");
    expect(msg).toContain("Thick Cold Coffee × 2 = ₹178");

    const url = getWhatsAppUrl(msg, "9876500002");
    expect(url).toContain("https://wa.me/919876500002?text=");
    expect(getWhatsAppUrl(msg, "")).toBeNull();
  });
});
