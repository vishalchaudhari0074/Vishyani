import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WelcomeScreen } from "../components/customer/WelcomeScreen";
import { MenuPage } from "../customer/MenuPage";
import { InvalidTable } from "../components/InvalidTable";
import type { ResolvedCustomerContext } from "../types/saas";

function buildContext(overrides: Partial<NonNullable<ResolvedCustomerContext["cafe"]>> & {
  tableNumber: number;
  cafePublicCode: string;
  tableToken: string;
}): ResolvedCustomerContext {
  return {
    valid: true,
    cafePublicCode: overrides.cafePublicCode,
    tableToken: overrides.tableToken,
    cafe: {
      id: overrides.id || "cafe-a",
      franchiseId: overrides.franchiseId || "fran-1",
      franchiseName: overrides.franchiseName || "Test Franchise",
      name: overrides.name || "SUTO CAFE",
      publicCode: overrides.cafePublicCode,
      logoUrl: overrides.logoUrl,
      tagline: "Scan · Order · Enjoy",
      currencySymbol: "₹",
      timezone: "Asia/Kolkata",
      primaryColor: overrides.primaryColor || "#132043",
      accentColor: overrides.accentColor || "#2f5fde",
      highlightColor: overrides.highlightColor || "#f4b400",
      paperColor: overrides.paperColor || "#f5f6fa",
      customerSettings: {},
      rewardsEnabled: false,
      welcome: overrides.welcome,
    },
    table: {
      id: `tbl-${overrides.tableNumber}`,
      qrCodeId: `qr-${overrides.tableNumber}`,
      tableNumber: overrides.tableNumber,
      tableName: null,
    },
    categories: [{ id: "cat-1", name: "Signatures", icon: "☕", sortOrder: 1 }],
    menuItems: [
      {
        id: "item-1",
        categoryId: "cat-1",
        name: `${overrides.name || "Cafe"} Special`,
        description: "Chef signature",
        price: 199,
        isVeg: true,
        isAvailable: true,
      },
    ],
  };
}

describe("Dynamic Cafe-Branded Animated Welcome Screen", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders three distinct cafe welcome identities independently (Blue/White, Brown/Cream, Black/Gold)", () => {
    const cafes = [
      {
        cafeName: "SUTO CAFE",
        tableNumber: 3,
        welcome: {
          enabled: true,
          heading: "Welcome to SUTO CAFE",
          subtitle: "Artisan Cold Brew & Kitchen",
          message: "Freshly brewed happiness awaits at your table.",
          logoUrl: "https://cdn.example.com/suto-logo.png",
          primaryColor: "#132043",
          secondaryColor: "#1e3a8a",
          backgroundColor: "#0f172a",
          accentColor: "#2563eb",
          highlightColor: "#ffffff",
          fontPreference: "display" as const,
          animationStyle: "elegant_fade" as const,
          durationSeconds: 3,
        },
      },
      {
        cafeName: "Coffee House",
        tableNumber: 7,
        welcome: {
          enabled: true,
          heading: "Welcome to Coffee House",
          subtitle: "Warm Roasted Comfort",
          message: "Your cozy espresso ritual begins right here.",
          logoUrl: "https://cdn.example.com/coffee-house.png",
          primaryColor: "#4a2c18",
          secondaryColor: "#78350f",
          backgroundColor: "#29180d",
          accentColor: "#b45309",
          highlightColor: "#fef3c7",
          fontPreference: "serif" as const,
          animationStyle: "floating_elements" as const,
          durationSeconds: 2.8,
        },
      },
      {
        cafeName: "Royal Dine",
        tableNumber: 12,
        welcome: {
          enabled: true,
          heading: "Welcome to Royal Dine",
          subtitle: "Fine Culinary Experience",
          message: "Reserve elegance on every plate.",
          logoUrl: "https://cdn.example.com/royal-dine.png",
          primaryColor: "#111111",
          secondaryColor: "#1f1f1f",
          backgroundColor: "#09090b",
          accentColor: "#b45309",
          highlightColor: "#facc15",
          fontPreference: "serif" as const,
          animationStyle: "premium_luxury" as const,
          durationSeconds: 3.5,
        },
      },
    ];

    for (const c of cafes) {
      const { unmount } = render(
        <WelcomeScreen
          cafeName={c.cafeName}
          tableNumber={c.tableNumber}
          welcome={c.welcome}
          onComplete={() => {}}
        />
      );

      const overlay = screen.getByTestId("cafe-welcome-screen");
      expect(overlay).toHaveAttribute("data-animation-style", c.welcome.animationStyle);
      expect(screen.getByText(c.welcome.heading)).toBeInTheDocument();
      expect(screen.getByText(c.welcome.message)).toBeInTheDocument();
      expect(screen.getByText(`Table ${c.tableNumber}`)).toBeInTheDocument();
      const logo = screen.getByAltText(`${c.cafeName} logo`) as HTMLImageElement;
      expect(logo.src).toBe(c.welcome.logoUrl);

      unmount();
    }
  });

  it("transitions smoothly to the cafe menu via Skip without losing cart items or table identity", () => {
    vi.useFakeTimers();
    sessionStorage.setItem("cafora_cart_cafe-a_tbl-5", JSON.stringify({ "item-1": 2 }));

    const ctx = buildContext({
      id: "cafe-a",
      name: "SUTO CAFE",
      cafePublicCode: "suto-cafe",
      tableToken: "tok-a",
      tableNumber: 5,
      welcome: {
        enabled: true,
        heading: "Welcome to SUTO CAFE",
        subtitle: "Brewed Fresh",
        message: "Order cleanly from Table 5.",
        primaryColor: "#132043",
        secondaryColor: "#1b2b57",
        backgroundColor: "#0b132b",
        accentColor: "#2f5fde",
        highlightColor: "#f4b400",
        fontPreference: "display",
        animationStyle: "smooth_zoom",
        durationSeconds: 3,
      },
    });

    render(<MenuPage resolvedContext={ctx} />);

    expect(screen.getByTestId("cafe-welcome-screen")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Skip/i }));
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.queryByTestId("cafe-welcome-screen")).not.toBeInTheDocument();
    expect(screen.getByText("SUTO CAFE Special")).toBeInTheDocument();
    // Preserves table badge & existing 2 items in cart
    expect(screen.getByText(/Table 5/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /items in cart/i })).toBeInTheDocument();
  });

  it("auto-transitions after configured duration and respects OS prefers-reduced-motion", () => {
    vi.useFakeTimers();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const onComplete = vi.fn();
    render(
      <WelcomeScreen
        cafeName="Coffee House"
        tableNumber={2}
        welcome={{
          enabled: true,
          heading: "Welcome to Coffee House",
          subtitle: "Warm Roast",
          message: "Reduced motion safe.",
          primaryColor: "#4a2c18",
          secondaryColor: "#78350f",
          backgroundColor: "#29180d",
          accentColor: "#b45309",
          highlightColor: "#fef3c7",
          fontPreference: "serif",
          animationStyle: "gradient_motion",
          durationSeconds: 3,
        }}
        onComplete={onComplete}
      />
    );

    // Reduced motion downgrades heavy animation cleanly to 'minimal'
    expect(screen.getByTestId("cafe-welcome-screen")).toHaveAttribute("data-animation-style", "minimal");

    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid/revoked QR scans without showing welcome screen", () => {
    render(<InvalidTable reason="This QR code has been revoked." />);
    expect(screen.getByText("This QR code has been revoked.")).toBeInTheDocument();
    expect(screen.queryByTestId("cafe-welcome-screen")).not.toBeInTheDocument();
  });
});
