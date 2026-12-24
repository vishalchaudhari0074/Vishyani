import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LandingPage } from "../pages/public/LandingPage";
import { NotFoundPage } from "../pages/public/NotFoundPage";
import { SeoHead } from "../components/seo/SeoHead";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import { ToastProvider, useToast } from "../components/ui/ToastProvider";
import { AccountPage } from "../customer/AccountPage";
import { InvalidTable } from "../components/InvalidTable";

afterEach(() => {
  cleanup();
});

describe("Phase 4 & Phase 5 — UI/UX and Technical SEO", () => {
  it("renders public LandingPage with semantic h1, mobile menu toggle, mailto link, dynamic year, and indexable SEO", () => {
    const onSignIn = vi.fn();
    render(<LandingPage onSignIn={onSignIn} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Smart QR Ordering/i);
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain("/");

    const emailLinks = screen.getAllByRole("link", { name: /support@vishyani\.app/i });
    expect(emailLinks[0]).toHaveAttribute("href", "mailto:support@vishyani.app");

    const year = String(new Date().getFullYear());
    expect(screen.getByText(new RegExp(`©\\s*${year}\\s*Vishyani`, "i"))).toBeInTheDocument();

    const menuBtn = screen.getByRole("button", { name: /Open navigation menu/i });
    expect(menuBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(menuBtn);
    expect(screen.getByRole("navigation", { name: /Mobile navigation/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it("renders custom NotFoundPage with noindex, nofollow and working navigation buttons", () => {
    const onGoHome = vi.fn();
    const onGoLogin = vi.fn();
    render(<NotFoundPage onGoHome={onGoHome} onGoLogin={onGoLogin} />);

    expect(screen.getByRole("heading", { name: /Page Not Found/i })).toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");

    fireEvent.click(screen.getByRole("button", { name: /Go to Home/i }));
    fireEvent.click(screen.getByRole("button", { name: /Sign In Portal/i }));
    expect(onGoHome).toHaveBeenCalledTimes(1);
    expect(onGoLogin).toHaveBeenCalledTimes(1);
  });

  it("updates document metadata via SeoHead", () => {
    render(
      <SeoHead
        title="Custom Test Title"
        description="Custom test description"
        robots="noindex, follow"
        canonicalPath="/test-path"
      />
    );

    expect(document.title).toBe("Custom Test Title");
    expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Custom test description"
    );
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, follow");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain("/test-path");
  });

  it("supports ConfirmModal confirmation and Escape cancellation", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        open={true}
        title="Delete Table"
        message="Are you sure?"
        destructive={true}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Confirm/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("displays accessible success and error toasts via ToastProvider", () => {
    function DemoTrigger() {
      const toast = useToast();
      return (
        <div>
          <button onClick={() => toast.success("Saved successfully!")}>Trigger Success</button>
          <button onClick={() => toast.error("Save failed!")}>Trigger Error</button>
        </div>
      );
    }

    render(
      <ToastProvider>
        <DemoTrigger />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Trigger Success/i }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved successfully!");

    fireEvent.click(screen.getByRole("button", { name: /Trigger Error/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("Save failed!");

    fireEvent.click(screen.getAllByRole("button", { name: /Dismiss notification/i })[0]);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders clickable tel: link on AccountPage when contactNumber is configured", () => {
    render(
      <AccountPage
        tableNumber={4}
        cafeName="Cafora Roasters"
        tagline="Freshly Brewed"
        contactNumber="+91 98765 43210"
        onGoToMenu={() => {}}
        onGoToOrders={() => {}}
      />
    );

    const telLink = screen.getByRole("link", { name: /\+91 98765 43210/i });
    expect(telLink).toHaveAttribute("href", "tel:+919876543210");
  });

  it("renders home and portal actions on InvalidTable", () => {
    const onHome = vi.fn();
    const onAdmin = vi.fn();
    render(<InvalidTable onHomeClick={onHome} onAdminClick={onAdmin} />);

    fireEvent.click(screen.getByRole("button", { name: /Back to Vishyani Home/i }));
    fireEvent.click(screen.getByRole("button", { name: /Staff \/ Admin Portal/i }));
    expect(onHome).toHaveBeenCalledTimes(1);
    expect(onAdmin).toHaveBeenCalledTimes(1);
  });
});
