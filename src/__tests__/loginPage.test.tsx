import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdminLoginPage } from "../pages/admin/AdminLoginPage";
import type { AuthContextResponse } from "../types/saas";

const loginMock = vi.fn();
const resetMock = vi.fn();

vi.mock("../services/authService", () => ({
  loginWithEmailPassword: (...args: any[]) => loginMock(...args),
  sendPasswordResetEmail: (...args: any[]) => resetMock(...args),
}));

describe("Redesigned Vishyani Login Experience", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    loginMock.mockReset();
    resetMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("plays reusable Cafora WelcomeScreen once on initial visit and transitions smoothly to login", () => {
    vi.useFakeTimers();
    render(<AdminLoginPage onLoginSuccess={() => {}} />);

    expect(screen.getByTestId("cafe-welcome-screen")).toBeInTheDocument();
    expect(screen.getByText("Welcome to Vishyani")).toBeInTheDocument();
    expect(screen.getByText("VISHYANI PLATFORM")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Continue to Sign In/i }));
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.queryByTestId("cafe-welcome-screen")).not.toBeInTheDocument();
    expect(screen.getByText("Welcome Back!")).toBeInTheDocument();
    expect(screen.getByText(/Everything Your Cafe Needs\./i)).toBeInTheDocument();
    expect(sessionStorage.getItem("cafora_portal_intro_seen")).toBe("1");
  });

  it("skips intro on repeat internal visits and allows password show/hide, remember email, and sign in across roles", async () => {
    sessionStorage.setItem("cafora_portal_intro_seen", "1");

    const roles: Array<"master_admin" | "franchise_admin" | "cafe_admin" | "staff"> = [
      "master_admin",
      "franchise_admin",
      "cafe_admin",
      "staff",
    ];

    for (const role of roles) {
      localStorage.clear();
      const ctx: AuthContextResponse = {
        authenticated: true,
        primary_role: role,
        is_master_admin: role === "master_admin",
        user: { id: `u-${role}`, email: `${role}@cafora.app`, full_name: role },
      };
      loginMock.mockResolvedValueOnce({ success: true, context: ctx });

      const onSuccess = vi.fn();
      const { unmount } = render(<AdminLoginPage onLoginSuccess={onSuccess} />);

      expect(screen.queryByTestId("cafe-welcome-screen")).not.toBeInTheDocument();

      const emailInput = screen.getByLabelText(/Account Email/i) as HTMLInputElement;
      const passInput = screen.getByLabelText(/^Password$/i) as HTMLInputElement;

      expect(passInput.type).toBe("password");
      fireEvent.click(screen.getByRole("button", { name: /Show password/i }));
      expect(passInput.type).toBe("text");

      fireEvent.change(emailInput, { target: { value: `${role}@cafora.app` } });
      fireEvent.change(passInput, { target: { value: "StrongPass123!" } });
      fireEvent.click(screen.getByLabelText(/Remember my email/i));
      fireEvent.click(screen.getByRole("button", { name: /Sign In to Vishyani/i }));

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalledWith(ctx);
      });
      expect(localStorage.getItem("cafora_remembered_email")).toBe(`${role}@cafora.app`);
      unmount();
    }
  });

  it("supports Forgot Password recovery flow and smooth Back to Sign In navigation", async () => {
    sessionStorage.setItem("cafora_portal_intro_seen", "1");
    resetMock.mockResolvedValueOnce({ success: true });

    render(<AdminLoginPage onLoginSuccess={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: /Forgot password\?/i }));
    expect(screen.getByText(/Account Recovery/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Account Email/i), {
      target: { value: "owner@cafora.app" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send Reset Link/i }));

    await waitFor(() => {
      expect(resetMock).toHaveBeenCalledWith("owner@cafora.app");
      expect(
        screen.getByText(/Password reset link sent if an account exists for that email\./i)
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Back to Sign In/i }));
    expect(screen.getByText("Welcome Back!")).toBeInTheDocument();
  });

  it("displays clear inline error alert on invalid login credentials", async () => {
    sessionStorage.setItem("cafora_portal_intro_seen", "1");
    loginMock.mockResolvedValueOnce({ success: false, error: "Invalid login credentials" });

    render(<AdminLoginPage onLoginSuccess={() => {}} />);

    fireEvent.change(screen.getByLabelText(/Account Email/i), {
      target: { value: "wrong@cafora.app" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "WrongPass" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign In to Vishyani/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid login credentials");
  });
});
