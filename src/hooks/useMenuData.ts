import { useState, useEffect, useCallback } from "react";
import { resolveQrMenuContext } from "../services/orderService";
import type { ResolvedCustomerContext } from "../types/saas";

export function useQrMenuContext(cafePublicCode?: string, tableToken?: string) {
  const [context, setContext] = useState<ResolvedCustomerContext | null>(null);
  const [loading, setLoading] = useState(true);

  const loadContext = useCallback(async () => {
    if (!cafePublicCode || !tableToken) {
      setContext(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const resolved = await resolveQrMenuContext(cafePublicCode, tableToken);
      setContext(resolved);
    } catch (err) {
      setContext({
        valid: false,
        reason: err instanceof Error ? err.message : "Failed to load menu.",
        cafePublicCode,
        tableToken,
      });
    } finally {
      setLoading(false);
    }
  }, [cafePublicCode, tableToken]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  return { context, loading, reload: loadContext };
}
