import type { OrderDetails } from "../types";
import { getTodayDateString } from "./dateUtils";

/**
 * Strips whitespace, +91, leading 91 (12 digits), or leading 0 (11 digits)
 * and returns a normalized 10-digit Indian mobile number, or empty string if invalid.
 */
export function normalizeIndianPhone(phone: string): string {
  let cleanPhone = (phone || "").trim().replace(/\D/g, "");
  if (cleanPhone.startsWith("91") && cleanPhone.length === 12) cleanPhone = cleanPhone.slice(2);
  else if (cleanPhone.startsWith("0") && cleanPhone.length === 11) cleanPhone = cleanPhone.slice(1);
  return /^[6-9]\d{9}$/.test(cleanPhone) ? cleanPhone : "";
}

/**
 * Validates a 10-digit Indian mobile number (starts with 6, 7, 8, or 9).
 */
export function isValidIndianPhone(phone: string): boolean {
  return normalizeIndianPhone(phone) !== "";
}

/**
 * Validates a customer name (2-50 chars, alphabetic character present, no HTML tags).
 */
export function isValidCustomerName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 50) return false;
  if (/<[^>]*>/g.test(trimmed)) return false;
  return /[a-zA-Z]/.test(trimmed);
}

/**
 * Generates a local-date Order ID prefix (SC-YYYYMMDD-XXXX).
 */
export function generateOrderId(): string {
  const dateStr = getTodayDateString().replace(/-/g, "");
  const uniqueNum = String(Math.floor(1000 + (Date.now() % 8999) + Math.random() * 100));
  return `SC-${dateStr}-${uniqueNum}`;
}

/**
 * Formats order data into WhatsApp message text using the cafe's live branding & currency.
 */
export function formatWhatsAppOrderMessage(
  order: OrderDetails,
  cafeName = "Vishyani",
  currencySymbol = "₹"
): string {
  const itemsList = order.lines
    .map(
      (line, index) =>
        `${index + 1}. ${line.item.name} × ${line.quantity} = ${currencySymbol}${line.lineTotal}`
    )
    .join("\n");

  const tableLabel = order.tableName ? `${order.tableName} (#${order.tableNumber})` : `${order.tableNumber}`;

  return (
    `🔔 *NEW ORDER — ${cafeName.toUpperCase()}*\n\n` +
    `🪑 *Table:* ${tableLabel}\n` +
    `👤 *Customer:* ${order.customer.name.trim()}\n` +
    `📱 *Phone:* ${order.customer.phone.trim()}\n\n` +
    `🍽️ *ORDER DETAILS*\n` +
    `${itemsList}\n\n` +
    `💰 *TOTAL: ${currencySymbol}${order.totalAmount}*\n\n` +
    `🆔 *Order ID:* ${order.orderId}\n` +
    `⏰ *Time:* ${order.orderTime}\n\n` +
    `Please prepare the order for Table ${order.tableNumber}.`
  );
}

/**
 * Generates standard WhatsApp click-to-chat URL for the cafe's configured WhatsApp number.
 */
export function getWhatsAppUrl(message: string, cafeWhatsappNumber?: string | null): string | null {
  const rawNumber = (cafeWhatsappNumber || "").trim();
  const cleanNum = rawNumber.replace(/\D/g, "");
  if (!cleanNum || cleanNum.length < 10) return null;

  const formattedPhone =
    cleanNum.startsWith("91") && cleanNum.length === 12
      ? cleanNum
      : cleanNum.length === 10
      ? `91${cleanNum}`
      : cleanNum;

  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
}
