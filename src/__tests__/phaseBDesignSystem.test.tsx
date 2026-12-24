import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SpotlightCard } from "../components/ui/SpotlightCard";
import { ShinyText } from "../components/ui/ShinyText";

afterEach(() => {
  cleanup();
});

describe("Phase B — Zero-Dependency React Bits Components", () => {
  it("renders SpotlightCard children and tracks pointer glow on hover/leave", () => {
    const { container } = render(
      <SpotlightCard data-testid="spot-card">
        <span>Revenue KPI</span>
      </SpotlightCard>
    );

    expect(screen.getByText("Revenue KPI")).toBeInTheDocument();
    const card = screen.getByTestId("spot-card");
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();

    fireEvent.mouseMove(card, { clientX: 40, clientY: 20 });
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();

    fireEvent.mouseLeave(card);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("renders ShinyText with CSS animation and supports disabled fallback", () => {
    const { rerender } = render(<ShinyText>Multi-Franchise OS</ShinyText>);
    const animated = screen.getByText("Multi-Franchise OS");
    expect(animated.className).toContain("vishyani-shiny-text");

    rerender(<ShinyText disabled={true}>Static Text</ShinyText>);
    const staticEl = screen.getByText("Static Text");
    expect(staticEl.className).not.toContain("vishyani-shiny-text");
  });
});
