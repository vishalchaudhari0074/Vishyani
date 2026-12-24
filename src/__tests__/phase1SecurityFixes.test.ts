import { describe, expect, it, vi, beforeEach } from "vitest";
import { formatPdfCurrency } from "../services/salesReportService";
import { uploadCafeAsset } from "../services/cafeSettingsService";

const { updateEqChain, selectCountChain } = vi.hoisted(() => {
  const updateEqChain = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
  };
  const selectCountChain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    in: vi.fn().mockResolvedValue({ count: 0, error: null }),
  };
  return { updateEqChain, selectCountChain };
});

vi.mock("../services/supabaseClient", () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: vi.fn((table: string) => (table === "orders" ? selectCountChain : updateEqChain)),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn().mockResolvedValue({ error: null }),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: "https://example.com/a.png" } })),
      })),
    },
  },
}));

import { updateCafeTable } from "../services/tableQrService";

describe("Phase 1 Security & Bug Fix Regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateEqChain.eq.mockReturnValueOnce(updateEqChain).mockResolvedValueOnce({ error: null });
    selectCountChain.in.mockResolvedValue({ count: 0, error: null });
  });

  it("rejects SVG uploads and oversized images in uploadCafeAsset", async () => {
    const svgFile = new File(["<svg></svg>"], "evil.svg", { type: "image/svg+xml" });
    const svgRes = await uploadCafeAsset({ franchiseId: "f1", cafeId: "c1", folder: "logo", file: svgFile });
    expect(svgRes.success).toBe(false);
    expect(svgRes.error).toMatch(/PNG, JPEG, and WebP/i);

    const bigFile = new File([new Uint8Array(6 * 1024 * 1024)], "big.png", { type: "image/png" });
    const bigRes = await uploadCafeAsset({ franchiseId: "f1", cafeId: "c1", folder: "logo", file: bigFile });
    expect(bigRes.success).toBe(false);
    expect(bigRes.error).toMatch(/5 MB/i);
  });

  it("formats PDF currency dynamically while keeping Rs. for INR", () => {
    expect(formatPdfCurrency(250, "₹")).toBe("Rs. 250.00");
    expect(formatPdfCurrency(250, "$")).toBe("$ 250.00");
  });

  it("resets table status to Available when reactivating an inactive table with no active orders", async () => {
    const res = await updateCafeTable({
      tableId: "t1",
      cafeId: "c1",
      tableNumber: 1,
      tableName: "Table 1",
      capacity: 4,
      isActive: true,
    });
    expect(res.success).toBe(true);
    expect(updateEqChain.update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: true, status: "Available" })
    );
  });

  it("restores table status to Occupied when reactivating a table with active orders", async () => {
    selectCountChain.in.mockResolvedValueOnce({ count: 2, error: null });
    const res = await updateCafeTable({
      tableId: "t1",
      cafeId: "c1",
      tableNumber: 1,
      tableName: "Table 1",
      capacity: 4,
      isActive: true,
    });
    expect(res.success).toBe(true);
    expect(updateEqChain.update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: true, status: "Occupied" })
    );
  });
});
