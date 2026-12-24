import { useState, useEffect } from "react";

export interface QrRouteParams {
  cafePublicCode: string;
  tableToken: string;
}

/**
 * Parses `/menu/{cafe-public-code}/{table-token}` from window.location.pathname.
 */
export function parseQrRouteFromLocation(): QrRouteParams | null {
  const parts = window.location.pathname.split("/").filter(Boolean);
  if (parts.length === 3 && parts[0] === "menu" && parts[1] && parts[2]) {
    return {
      cafePublicCode: decodeURIComponent(parts[1]),
      tableToken: decodeURIComponent(parts[2]),
    };
  }
  return null;
}

export function useTableRoute() {
  const [qrRoute, setQrRoute] = useState<QrRouteParams | null>(parseQrRouteFromLocation);

  useEffect(() => {
    const handleUrlChange = () => {
      setQrRoute(parseQrRouteFromLocation());
    };
    window.addEventListener("popstate", handleUrlChange);
    return () => window.removeEventListener("popstate", handleUrlChange);
  }, []);

  return { qrRoute, refreshRoute: () => setQrRoute(parseQrRouteFromLocation()) };
}
