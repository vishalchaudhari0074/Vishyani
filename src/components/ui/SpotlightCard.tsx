import { useRef, useState, type HTMLAttributes, type ReactNode } from "react";

export interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  spotlightColor?: string;
  theme?: "light" | "dark";
}

/**
 * Lightweight, zero-dependency spotlight surface adapted from React Bits SpotlightCard.
 * Tracks pointer movement via GPU-composited radial gradients and respects
 * prefers-reduced-motion cleanly.
 */
export function SpotlightCard({
  children,
  spotlightColor,
  theme = "light",
  className = "",
  onMouseMove,
  onMouseLeave,
  ...rest
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const glowColor =
    spotlightColor ||
    (theme === "dark" ? "rgba(244, 180, 0, 0.16)" : "rgba(47, 95, 222, 0.10)");

  const handleMove: React.MouseEventHandler<HTMLDivElement> = (e) => {
    onMouseMove?.(e);
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const handleLeave: React.MouseEventHandler<HTMLDivElement> = (e) => {
    onMouseLeave?.(e);
    setPos(null);
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative overflow-hidden ${className}`}
      {...rest}
    >
      {pos && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, ${glowColor}, transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-[1] h-full">{children}</div>
    </div>
  );
}
