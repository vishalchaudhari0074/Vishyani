import { describe, it, expect, vi, beforeEach } from "vitest";
import { loginWithEmailPassword } from "../services/authService";
import { createCustomerOrder } from "../services/orderService";
import { saveCafe, updateFranchiseBranding } from "../services/franchiseService";
import { archiveCafeTable, createDynamicCafeTable } from "../services/tableQrService";
import { parseQrRouteFromLocation } from "../hooks/useTable";

const rpcMock = vi.fn();
const signInMock = vi.fn();
const signOutMock = vi.fn().mockResolvedValue({});
const getSessionMock = vi.fn();
const insertCafeSpy = vi.fn();

vi.mock("../services/supabaseClient", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      signInWithPassword: (...args: any[]) => signInMock(...args),
      signOut: () => signOutMock(),
      getSession: () => getSessionMock(),
    },
    rpc: (...args: any[]) => rpcMock(...args),
    from: (table: string) => ({
      insert: (payload: any) => {
        insertCafeSpy(table, payload);
        return {
          select: () => ({
            single: () => Promise.resolve({ data: { id: "cafe-new", ...payload }, error: null }),
          }),
        };
      },
    }),
  },
}));

describe("Security, Tenant Isolation & Service Contracts", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    signInMock.mockReset();
    signOutMock.mockClear();
    getSessionMock.mockReset();
    insertCafeSpy.mockClear();
  });

  it("rejects hardcoded fallback passwords and suspended users in loginWithEmailPassword", async () => {
    signInMock.mockResolvedValue({ data: { user: null }, error: { message: "Invalid login credentials" } });
    const bad = await loginWithEmailPassword("anyone@evil.com", "sutomahima@13");
    expect(bad.success).toBe(false);
    expect(bad.error).toContain("Invalid");

    signInMock.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    getSessionMock.mockResolvedValue({ data: { session: { access_token: "jwt" } } });
    rpcMock.mockResolvedValue({
      data: { authenticated: false, suspended: true, error: "Your account has been suspended." },
      error: null,
    });

    const suspended = await loginWithEmailPassword("suspended@cafe.com", "StrongPass123!");
    expect(suspended.success).toBe(false);
    expect(suspended.error).toContain("suspended");
    expect(signOutMock).toHaveBeenCalled();
  });

  it("returns honest error when create_order RPC fails (never fakes success via localStorage)", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "QR code revoked" } });

    const res = await createCustomerOrder({
      cafePublicCode: "suto-dhp",
      tableToken: "revoked-token",
      customerName: "Rohan",
      customerPhone: "9876543210",
      lines: [
        {
          item: {
            id: "m1",
            categoryId: "c1",
            name: "Coffee",
            description: "",
            price: 89,
            isVeg: true,
            isAvailable: true,
          },
          quantity: 1,
          lineTotal: 89,
        },
      ],
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("QR code revoked");
  });

  it("prevents Franchise Admin from enabling modules disabled by Master Admin's franchise model", async () => {
    await saveCafe({
      franchise_id: "fran-1",
      name: "New Branch",
      cafe_code: "BR-01",
      public_code: "new-branch",
      feature_config: {
        qr_ordering: true,
        rewards: true,
        custom_integrations: true,
      },
      allowedFranchiseFeatures: {
        qr_ordering: true,
        rewards: false,
        custom_integrations: false,
      },
    });

    expect(insertCafeSpy).toHaveBeenCalledTimes(1);
    const [, inserted] = insertCafeSpy.mock.calls[0];
    expect(inserted.feature_config.qr_ordering).toBe(true);
    expect(inserted.feature_config.rewards).toBe(false);
    expect(inserted.feature_config.custom_integrations).toBe(false);
  });

  it("supports >25 dynamic tables and warns before archiving a table with active orders", async () => {
    rpcMock.mockResolvedValueOnce({
      data: { success: true, tableId: "t-30", qrToken: "tok_30_abc" },
      error: null,
    });
    const created = await createDynamicCafeTable({ cafeId: "cafe-1", tableNumber: 30, tableName: "Terrace 30" });
    expect(created.success).toBe(true);
    expect(created.qrToken).toBe("tok_30_abc");

    rpcMock.mockResolvedValueOnce({
      data: { success: false, requiresConfirmation: true, activeOrderCount: 2 },
      error: null,
    });
    const archiveWarn = await archiveCafeTable("t-30", false);
    expect(archiveWarn.requiresConfirmation).toBe(true);
    expect(archiveWarn.activeOrderCount).toBe(2);
  });

  it("parses token-based QR URLs and ignores predictable legacy ?table= queries", () => {
    window.history.pushState({}, "", "/menu/suto-dharampeth/abcdef1234567890abcdef1234567890");
    expect(parseQrRouteFromLocation()).toEqual({
      cafePublicCode: "suto-dharampeth",
      tableToken: "abcdef1234567890abcdef1234567890",
    });

    window.history.pushState({}, "", "/?table=3");
    expect(parseQrRouteFromLocation()).toBeNull();
  });

  it("saves franchise branding and optional bulk cafe theme rollout via update_franchise_branding RPC", async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        success: true,
        branding_config: {
          primary_color: "#991b1b",
          accent_color: "#ea580c",
          highlight_color: "#fbbf24",
        },
      },
      error: null,
    });

    const res = await updateFranchiseBranding({
      franchiseId: "fran-1",
      brandingConfig: {
        primary_color: "#991b1b",
        accent_color: "#ea580c",
        highlight_color: "#fbbf24",
      },
      applyToCafes: true,
    });

    expect(res.success).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("update_franchise_branding", {
      p_franchise_id: "fran-1",
      p_branding_config: {
        primary_color: "#991b1b",
        accent_color: "#ea580c",
        highlight_color: "#fbbf24",
      },
      p_logo_url: null,
      p_apply_to_cafes: true,
    });
  });
});
