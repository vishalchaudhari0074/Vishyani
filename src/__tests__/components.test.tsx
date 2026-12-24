import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TableQRCard } from "../components/TableQRCard";
import { InvalidTable } from "../components/InvalidTable";
import { OrderReviewModal } from "../components/OrderReviewModal";
import { CustomerBottomNav } from "../components/customer/CustomerBottomNav";
import { Header } from "../components/Header";
import { PortalLayout } from "../components/layout/PortalLayout";
import { RewardsPage } from "../customer/RewardsPage";

vi.mock("../services/rewardService", () => ({
  fetchCustomerRewardContext: vi.fn().mockResolvedValue({
    success: true,
    campaign: { id: "r1", name: "Free Cold Brew", description: "5 stamps = Free Cold Brew", requiredVisits: 5, isActive: true },
    activities: [
      {
        id: "a1",
        rewardId: "r1",
        visitNumber: 1,
        activityType: "GOOGLE_REVIEW",
        title: "Review Custom Cafe X on Google",
        description: "Leave a 5-star review for Custom Cafe X",
        externalUrl: "https://example.com/custom-cafe-x-review",
        isActive: true,
      },
    ],
    profile: { customerPhone: "9876543210", rewardId: "r1", currentVisitCount: 0, currentStampCount: 0, cycleNumber: 1, status: "ACTIVE" },
    activeRequest: null,
    allRequests: [],
    stampHistory: [],
  }),
  submitRewardVerificationRequest: vi.fn(),
}));

describe("Multi-Tenant UI Components", () => {
  afterEach(() => {
    cleanup();
  });
  it("renders TableQRCard with cafe-specific token link and branding", () => {
    render(
      <TableQRCard
        tableNumber={14}
        tableName="Patio 14"
        cafeName="Urban Brew"
        cafePublicCode="urban-brew-kp"
        qrToken="tok_999888777666555444333222111000"
        qrVersion={2}
        baseUrl="https://cafora.example.com"
      />
    );

    expect(screen.getByText("Urban Brew")).toBeInTheDocument();
    expect(screen.getByText("PATIO 14 (#14)")).toBeInTheDocument();
    const previewLink = screen.getByRole("link", { name: /Preview/i });
    expect(previewLink).toHaveAttribute(
      "href",
      "https://cafora.example.com/menu/urban-brew-kp/tok_999888777666555444333222111000"
    );
    expect(screen.getByText("Scan to Order")).toBeInTheDocument();
    expect(screen.queryByText(/No need to call/i)).not.toBeInTheDocument();
  });

  it("normalizes legacy WhatsApp QR footer text to Scan to Order", () => {
    render(
      <TableQRCard
        tableNumber={2}
        cafeName="Shawarma Bar"
        cafePublicCode="shawarma-bar"
        qrToken="tok_abc"
        baseUrl="https://cafora.example.com"
        footerText="Scan to Order on WhatsApp"
      />
    );
    expect(screen.getByText("Scan to Order")).toBeInTheDocument();
    expect(screen.queryByText(/on WhatsApp/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/No need to call/i)).not.toBeInTheDocument();
  });

  it("applies custom cafe and franchise theme CSS variables in PortalLayout and Header", () => {
    const { container } = render(
      <PortalLayout
        title="Shawarma House"
        roleLabel="Level 2 • Franchise Admin"
        userEmail="admin@shawarma.com"
        navItems={[{ id: "overview", label: "Overview", icon: "📊" }]}
        activeTab="overview"
        onSelectTab={() => {}}
        onLogout={() => {}}
        theme={{
          primaryColor: "#991b1b",
          accentColor: "#ea580c",
          highlightColor: "#fbbf24",
          paperColor: "#fffaf7",
        }}
      >
        <Header
          tableNumber={3}
          cafeName="Shawarma Bar"
          tagline="Fresh & Hot"
          primaryColor="#991b1b"
          highlightColor="#fbbf24"
        />
      </PortalLayout>
    );

    const rootEl = container.firstChild as HTMLElement;
    expect(rootEl.style.getPropertyValue("--brand-primary")).toBe("153 27 27");
    expect(rootEl.style.getPropertyValue("--brand-accent")).toBe("234 88 12");
    expect(rootEl.style.getPropertyValue("--brand-highlight")).toBe("251 191 36");
  });

  it("renders InvalidTable message for revoked or invalid QR scans", () => {
    render(<InvalidTable reason="This QR code has been revoked." />);
    expect(screen.getByText("Table QR Unavailable")).toBeInTheDocument();
    expect(screen.getByText("This QR code has been revoked.")).toBeInTheDocument();
  });

  it("displays OrderReviewModal server error without placeholder SC-TEMP ID", () => {
    render(
      <OrderReviewModal
        tableNumber={5}
        customer={{ name: "Neha", phone: "9876543210" }}
        lines={[]}
        subtotal={150}
        totalAmount={150}
        submitError="Item is currently unavailable."
        onConfirmSendWhatsApp={() => {}}
        onEditOrder={() => {}}
        onEditCustomer={() => {}}
      />
    );

    expect(screen.getByText("Item is currently unavailable.")).toBeInTheDocument();
    expect(screen.queryByText(/SC-TEMP/)).not.toBeInTheDocument();
  });

  it("hides Rewards tab in CustomerBottomNav when disabled by franchise model", () => {
    const { rerender } = render(
      <CustomerBottomNav activeTab="menu" onTabChange={() => {}} rewardsEnabled={false} />
    );
    expect(screen.queryByText("Rewards")).not.toBeInTheDocument();

    rerender(<CustomerBottomNav activeTab="menu" onTabChange={() => {}} rewardsEnabled={true} />);
    expect(screen.getByText("Rewards")).toBeInTheDocument();
  });

  it("renders dynamic cafe-configured Visit 1 reward activity instead of hardcoded Suto Cafe handle", async () => {
    render(
      <RewardsPage
        cafeName="Custom Cafe X"
        cafePublicCode="custom-cafe-x"
        tableToken="tok123"
        customerInfo={{ name: "Kiran", phone: "9876543210" }}
        tableNumber={2}
        onGoToMenu={() => {}}
        onGoToOrders={() => {}}
      />
    );

    const buttons = await screen.findAllByText("Review Custom Cafe X on Google");
    expect(buttons.length).toBeGreaterThan(0);
    expect(screen.queryByText(/@sutocafe_nagpur/i)).not.toBeInTheDocument();
  });
});
