import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ToastProvider } from "../components/ui/ToastProvider";

const { provisionMock, fetchMembersMock, removeMemberMock } = vi.hoisted(() => ({
  provisionMock: vi.fn().mockResolvedValue({ success: true }),
  fetchMembersMock: vi.fn(),
  removeMemberMock: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("../services/authService", () => ({
  invokeUserProvisioning: (...args: unknown[]) => provisionMock(...args),
}));

vi.mock("../services/cafeSettingsService", () => ({
  fetchCafeMembers: (...args: unknown[]) => fetchMembersMock(...args),
  updateStaffMemberPermissions: vi.fn().mockResolvedValue({ success: true }),
  removeStaffMember: (...args: unknown[]) => removeMemberMock(...args),
}));

import { CafeStaffTab } from "../components/admin/CafeStaffTab";

describe("Phase C — Staff Password Reset & Safe Removal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchMembersMock.mockResolvedValue([
      {
        id: "m-admin",
        user_id: "u-admin",
        role: "cafe_admin",
        permissions: { orders: true, menu: true, tables: true, qr: true, rewards: true, reports: true, settings: true, staff: true },
        is_active: true,
        created_at: "2026-12-01T00:00:00Z",
        profile: { id: "u-admin", email: "owner@cafe.test", full_name: "Cafe Owner", is_active: true },
      },
      {
        id: "m-staff",
        user_id: "u-staff",
        role: "staff",
        permissions: { orders: true, menu: false, tables: true, qr: false, rewards: false, reports: false, settings: false, staff: false },
        is_active: true,
        created_at: "2026-12-02T00:00:00Z",
        profile: { id: "u-staff", email: "barista@cafe.test", full_name: "Barista One", is_active: true },
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it("resets a staff member password via invokeUserProvisioning", async () => {
    render(
      <ToastProvider>
        <CafeStaffTab cafeId="cafe-1" />
      </ToastProvider>
    );

    await screen.findByText("Barista One");
    const resetButtons = screen.getAllByRole("button", { name: /^Reset Password$/i });
    expect(resetButtons).toHaveLength(1);

    fireEvent.click(resetButtons[0]);
    fireEvent.change(screen.getByPlaceholderText(/New Password/i), {
      target: { value: "NewStrongPass9!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Update Password/i }));

    await waitFor(() => {
      expect(provisionMock).toHaveBeenCalledWith({
        action: "reset_user_password",
        cafeId: "cafe-1",
        targetUserId: "u-staff",
        password: "NewStrongPass9!",
      });
    });
  });

  it("confirms removal via ConfirmModal before deleting staff membership", async () => {
    render(
      <ToastProvider>
        <CafeStaffTab cafeId="cafe-1" />
      </ToastProvider>
    );

    await screen.findByText("Barista One");
    fireEvent.click(screen.getByRole("button", { name: /^Remove$/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(removeMemberMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^Remove Staff$/i }));

    await waitFor(() => {
      expect(removeMemberMock).toHaveBeenCalledWith("m-staff", "cafe-1");
    });
  });
});
