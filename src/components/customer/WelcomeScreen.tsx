import { useState, useEffect, useRef, type ReactNode } from "react";
import type { CustomerWelcomeConfig } from "../../types/saas";
import { getContrastTextColor } from "../../utils/themeUtils";
import {
  buildWelcomeBackdropStyle,
  getWelcomeFontClass,
  resolveWelcomeText,
} from "../../utils/welcomeUtils";

interface Props {
  cafeName: string;
  tableNumber?: number;
  tableName?: string | null;
  badgeText?: string;
  ctaLabel?: string;
  customLogoNode?: ReactNode;
  welcome: CustomerWelcomeConfig;
  onComplete: () => void;
  previewMode?: boolean;
}

export function WelcomeScreen({
  cafeName,
  tableNumber,
  tableName,
  badgeText,
  ctaLabel = "Explore Menu →",
  customLogoNode,
  welcome,
  onComplete,
  previewMode = false,
}: Props) {
  const [exiting, setExiting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const completedRef = useRef(false);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mql.addEventListener?.("change", listener);
    return () => mql.removeEventListener?.("change", listener);
  }, []);

  const triggerExit = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (prefersReducedMotion) {
      onComplete();
      return;
    }
    setExiting(true);
    setTimeout(() => {
      onComplete();
    }, 420);
  };

  useEffect(() => {
    setLogoFailed(false);
  }, [welcome.logoUrl]);

  useEffect(() => {
    const durationMs = Math.min(Math.max(Number(welcome.durationSeconds) || 2.8, 1), 8) * 1000;
    const effectiveMs = prefersReducedMotion ? Math.min(durationMs, 1600) : durationMs;

    const timer = setTimeout(() => {
      triggerExit();
    }, effectiveMs);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welcome.durationSeconds, prefersReducedMotion, welcome.animationStyle]);

  const anim = prefersReducedMotion ? "minimal" : welcome.animationStyle || "floating_elements";
  const fontClass = getWelcomeFontClass(welcome.fontPreference);
  const backdropStyle = buildWelcomeBackdropStyle(welcome);
  const accentColor = welcome.accentColor || "#2f5fde";
  const highlightColor = welcome.highlightColor || "#f4b400";
  const pillTextColor = getContrastTextColor(highlightColor);
  const buttonTextColor = getContrastTextColor(accentColor);

  const heading = resolveWelcomeText(welcome.heading, cafeName);
  const message = resolveWelcomeText(welcome.message, cafeName);
  const tableLabel = badgeText
    ? badgeText
    : tableName
      ? `${tableName} (#${tableNumber ?? 1})`
      : `Table ${tableNumber ?? 1}`;

  const containerAnimStyle: React.CSSProperties =
    anim === "gradient_motion" && !prefersReducedMotion
      ? { ...backdropStyle, transitionDuration: "400ms", animation: "caforaGradientShift 6s ease infinite" }
      : { ...backdropStyle, transitionDuration: "400ms" };

  return (
    <div
      role="dialog"
      aria-label={`Welcome to ${cafeName}`}
      data-testid="cafe-welcome-screen"
      data-animation-style={anim}
      style={containerAnimStyle}
      className={`${
        previewMode ? "relative min-h-[460px] rounded-2xl" : "fixed inset-0 z-50"
      } flex flex-col items-center justify-between overflow-hidden px-6 py-8 transition-all duration-300 ${
        exiting ? "opacity-0 scale-[1.03] pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Optional Cover Image with protective overlay */}
      {welcome.backgroundImageUrl && (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={welcome.backgroundImageUrl}
            alt=""
            className={`h-full w-full object-cover opacity-25 ${
              anim === "smooth_zoom" && !prefersReducedMotion ? "welcome-animate" : ""
            }`}
            style={
              anim === "smooth_zoom" && !prefersReducedMotion
                ? { animation: "caforaZoomHero 2.2s ease-out forwards" }
                : undefined
            }
          />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, ${welcome.backgroundColor}cc 0%, ${welcome.primaryColor}aa 100%)`,
            }}
          />
        </div>
      )}

      {/* Subtle decorative elements based on animation style */}
      {!prefersReducedMotion && (anim === "floating_elements" || anim === "elegant_fade") && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <span
            className="welcome-particle absolute top-14 left-8 h-24 w-24 rounded-full blur-2xl"
            style={{
              backgroundColor: `${accentColor}45`,
              animation: "caforaFloatParticle 5s ease-in-out infinite",
            }}
          />
          <span
            className="welcome-particle absolute bottom-24 right-6 h-32 w-32 rounded-full blur-3xl"
            style={{
              backgroundColor: `${highlightColor}35`,
              animation: "caforaFloatParticle 6.5s ease-in-out 0.6s infinite",
            }}
          />
        </div>
      )}

      {!prefersReducedMotion && anim === "premium_luxury" && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="welcome-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent"
            style={{ animation: "caforaLuxurySheen 2.4s ease-in-out infinite" }}
          />
          <div
            className="absolute inset-3 rounded-3xl border opacity-30"
            style={{ borderColor: highlightColor }}
          />
        </div>
      )}

      {/* Top Bar: Table Identity + Skip */}
      <div className="relative z-10 flex w-full max-w-[440px] items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold shadow-sm"
          style={{ backgroundColor: highlightColor, color: pillTextColor }}
        >
          <span>{badgeText ? "✨" : "🪑"}</span>
          <span>{tableLabel}</span>
        </div>

        <button
          type="button"
          onClick={triggerExit}
          className="rounded-full border border-white/25 bg-black/20 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-black/35 transition-colors"
        >
          Skip →
        </button>
      </div>

      {/* Center Stage: Logo, Cafe Name, Welcome Typography */}
      <div
        className="relative z-10 my-auto flex w-full max-w-[400px] flex-col items-center text-center px-2"
        style={
          anim === "smooth_zoom" && !prefersReducedMotion
            ? { animation: "caforaZoomHero 0.8s cubic-bezier(0.22, 1, 0.36, 1) both" }
            : undefined
        }
      >
        <div
          className={`relative mb-5 flex h-24 w-24 items-center justify-center rounded-3xl border bg-white/10 p-2 backdrop-blur-md shadow-2xl ${
            anim === "floating_elements" ? "welcome-float" : ""
          }`}
          style={{
            borderColor: anim === "premium_luxury" ? highlightColor : "rgba(255,255,255,0.22)",
            boxShadow: `0 18px 45px -12px ${accentColor}75`,
            animation:
              !prefersReducedMotion && anim === "floating_elements"
                ? "caforaFloatSlow 3.4s ease-in-out infinite"
                : !prefersReducedMotion && anim !== "minimal"
                  ? "caforaLogoScaleIn 0.65s cubic-bezier(0.22, 1, 0.36, 1) both"
                  : undefined,
          }}
        >
          {customLogoNode ? (
            <div className="flex h-full w-full items-center justify-center p-1">
              {customLogoNode}
            </div>
          ) : welcome.logoUrl && !logoFailed ? (
            <img
              src={welcome.logoUrl}
              alt={`${cafeName} logo`}
              onError={() => setLogoFailed(true)}
              className="h-full w-full rounded-2xl object-contain"
            />
          ) : (
            <span className={`${fontClass} text-4xl font-black uppercase text-white`}>
              {cafeName.trim().charAt(0) || "C"}
            </span>
          )}
        </div>

        <div
          className="text-[11px] font-bold uppercase tracking-[0.22em] opacity-85"
          style={{
            color: highlightColor,
            animation:
              !prefersReducedMotion && anim !== "minimal"
                ? "caforaFadeInUp 0.55s ease-out 0.1s both"
                : undefined,
          }}
        >
          {cafeName}
        </div>

        <h1
          className={`${fontClass} mt-2 text-3xl font-black tracking-wide leading-tight sm:text-4xl`}
          style={{
            animation:
              !prefersReducedMotion && anim !== "minimal"
                ? "caforaFadeInUp 0.65s ease-out 0.18s both"
                : undefined,
          }}
        >
          {heading}
        </h1>

        {welcome.subtitle && (
          <p
            className="mt-2 text-xs font-bold uppercase tracking-widest opacity-85"
            style={{
              animation:
                !prefersReducedMotion && anim !== "minimal"
                  ? "caforaFadeInUp 0.65s ease-out 0.28s both"
                  : undefined,
            }}
          >
            {welcome.subtitle}
          </p>
        )}

        <div
          className="my-4 h-0.5 w-14 rounded-full opacity-75"
          style={{ backgroundColor: highlightColor }}
        />

        {welcome.message && (
          <p
            className="max-w-xs text-sm leading-relaxed opacity-90"
            style={{
              animation:
                !prefersReducedMotion && anim !== "minimal"
                  ? "caforaFadeInUp 0.65s ease-out 0.36s both"
                  : undefined,
            }}
          >
            {message}
          </p>
        )}
      </div>

      {/* Bottom Action & Smooth Transition Progress */}
      <div className="relative z-10 flex w-full max-w-[340px] flex-col items-center gap-3">
        <button
          type="button"
          onClick={triggerExit}
          className="w-full rounded-2xl py-3 text-sm font-bold shadow-lg transition-transform active:scale-[0.98]"
          style={{ backgroundColor: accentColor, color: buttonTextColor }}
        >
          {ctaLabel}
        </button>

        <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="welcome-progress h-full origin-left rounded-full"
            style={{
              backgroundColor: highlightColor,
              animation: prefersReducedMotion
                ? undefined
                : `caforaProgressBar ${Math.min(Math.max(Number(welcome.durationSeconds) || 2.8, 1), 8)}s linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
