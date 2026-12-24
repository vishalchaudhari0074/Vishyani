import { useCallback, useMemo, useState, useEffect } from "react";
import type { CartState, CartLine, MenuItem } from "../types";

export function useCart(
  allAvailableItems: MenuItem[] = [],
  cafeId?: string | null,
  tableId?: string | null
) {
  const storageKey = useMemo(() => {
    if (cafeId && tableId) return `cafora_cart_${cafeId}_${tableId}`;
    return "cafora_cart_default";
  }, [cafeId, tableId]);

  const [cart, setCart] = useState<CartState>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as CartState) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      setCart(raw ? (JSON.parse(raw) as CartState) : {});
    } catch {
      setCart({});
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart, storageKey]);

  const increment = useCallback((itemId: string) => {
    setCart((prev) => ({ ...prev, [itemId]: (prev[itemId] ?? 0) + 1 }));
  }, []);

  const decrement = useCallback((itemId: string) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[itemId] ?? 0) - 1);
      const next = { ...prev, [itemId]: nextQty };
      if (nextQty === 0) delete next[itemId];
      return next;
    });
  }, []);

  const clear = useCallback(() => setCart({}), []);

  const lines: CartLine[] = useMemo(() => {
    const itemMap = new Map<string, MenuItem>();
    allAvailableItems.forEach((i) => itemMap.set(i.id, i));

    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const item = itemMap.get(itemId);
        if (!item || !item.isAvailable) return null;
        const lineTotal = Math.round(item.price * qty * 100) / 100;
        return { item, quantity: qty, lineTotal };
      })
      .filter((l): l is CartLine => l !== null);
  }, [cart, allAvailableItems]);

  const totalItems = useMemo(
    () => lines.reduce((sum, l) => sum + l.quantity, 0),
    [lines]
  );
  const subtotal = useMemo(
    () => Math.round(lines.reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100,
    [lines]
  );

  return { cart, lines, totalItems, subtotal, increment, decrement, clear };
}
