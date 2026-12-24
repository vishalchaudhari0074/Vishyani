import type { CustomerInfo } from "../types";

const BASE_KEY = "cafora_customer_profile";

function getKey(cafeId?: string): string {
  return cafeId ? `${BASE_KEY}_${cafeId}` : BASE_KEY;
}

export function getLocalCustomerProfile(cafeId?: string): CustomerInfo | undefined {
  try {
    const raw = localStorage.getItem(getKey(cafeId));
    return raw ? (JSON.parse(raw) as CustomerInfo) : undefined;
  } catch {
    return undefined;
  }
}

export function saveLocalCustomerProfile(info: CustomerInfo, cafeId?: string): void {
  try {
    localStorage.setItem(getKey(cafeId), JSON.stringify(info));
  } catch {
    // Ignore storage quota errors
  }
}
