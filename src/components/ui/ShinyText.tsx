import type { CSSProperties, ReactNode } from "react";

export interface ShinyTextProps {
  children: ReactNode;
  className?: string;
  speedSeconds?: number;
  disabled?: boolean;
  style?: CSSProperties;
}

/**
 * Lightweight, zero-dependency animated sheen text adapted from React Bits ShinyText.
 * Uses pure CSS background-clip gradient sweep and disables automatically under
 * prefers-reduced-motion.
 */
export function ShinyText({
  children,
  className = "",
  speedSeconds = 4,
  disabled = false,
  style,
}: ShinyTextProps) {
  if (disabled) {
    return (
      <span className={className} style={style}>
        {children}
      </span>
    );
  }

  return (
    <span
      className={`vishyani-shiny-text inline-block bg-clip-text text-transparent ${className}`}
      style={{
        backgroundImage:
          "linear-gradient(110deg, #f4b400 0%, #f4b400 40%, #fff6cc 50%, #f4b400 60%, #f4b400 100%)",
        backgroundSize: "220% 100%",
        animation: `vishyaniShinySweep ${Math.max(1.5, speedSeconds)}s linear infinite`,
        ...style,
      }}
    >
      {children}
    </span>
  );
}
