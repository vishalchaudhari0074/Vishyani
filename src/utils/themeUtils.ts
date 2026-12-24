import type { CSSProperties } from "react";

export interface BrandTheme {
  primaryColor?: string | null;
  accentColor?: string | null;
  highlightColor?: string | null;
  paperColor?: string | null;
}

export interface ResolvedBrandTheme {
  primaryColor: string;
  accentColor: string;
  highlightColor: string;
  paperColor: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  primaryColor: string;
  accentColor: string;
  highlightColor: string;
  paperColor: string;
}

export const DEFAULT_BRAND_THEME: ResolvedBrandTheme = {
  primaryColor: "#132043",
  accentColor: "#2f5fde",
  highlightColor: "#f4b400",
  paperColor: "#f5f6fa",
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "classic-navy",
    name: "Classic Navy",
    primaryColor: "#132043",
    accentColor: "#2f5fde",
    highlightColor: "#f4b400",
    paperColor: "#f5f6fa",
  },
  {
    id: "crimson-spice",
    name: "Crimson Spice",
    primaryColor: "#991b1b",
    accentColor: "#ea580c",
    highlightColor: "#fbbf24",
    paperColor: "#fffaf7",
  },
  {
    id: "espresso-roast",
    name: "Espresso Roast",
    primaryColor: "#3b2314",
    accentColor: "#b45309",
    highlightColor: "#f59e0b",
    paperColor: "#fbf8f4",
  },
  {
    id: "emerald-matcha",
    name: "Matcha Garden",
    primaryColor: "#064e3b",
    accentColor: "#059669",
    highlightColor: "#facc15",
    paperColor: "#f4fbf7",
  },
  {
    id: "royal-plum",
    name: "Royal Berry",
    primaryColor: "#4c1d95",
    accentColor: "#9333ea",
    highlightColor: "#fbbf24",
    paperColor: "#faf7ff",
  },
  {
    id: "charcoal-gold",
    name: "Charcoal Lounge",
    primaryColor: "#18181b",
    accentColor: "#d97706",
    highlightColor: "#facc15",
    paperColor: "#f8f8f8",
  },
];

export function normalizeHexColor(value: string | null | undefined, fallback: string): string {
  const raw = (value || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const [, r, g, b] = raw;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const normalized = normalizeHexColor(hex, DEFAULT_BRAND_THEME.primaryColor);
  const num = parseInt(normalized.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function hexToRgbChannels(hex: string): string {
  const [r, g, b] = hexToRgbTuple(hex);
  return `${r} ${g} ${b}`;
}

export function darkenHex(hex: string, ratio = 0.2): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n * (1 - ratio))));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function getContrastTextColor(hex: string): "#ffffff" | "#111827" {
  const [r, g, b] = hexToRgbTuple(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? "#111827" : "#ffffff";
}

export function resolveEffectiveTheme(
  cafeTheme?: BrandTheme | null,
  franchiseTheme?: BrandTheme | null
): ResolvedBrandTheme {
  return {
    primaryColor: normalizeHexColor(
      cafeTheme?.primaryColor || franchiseTheme?.primaryColor,
      DEFAULT_BRAND_THEME.primaryColor
    ),
    accentColor: normalizeHexColor(
      cafeTheme?.accentColor || franchiseTheme?.accentColor,
      DEFAULT_BRAND_THEME.accentColor
    ),
    highlightColor: normalizeHexColor(
      cafeTheme?.highlightColor || franchiseTheme?.highlightColor,
      DEFAULT_BRAND_THEME.highlightColor
    ),
    paperColor: normalizeHexColor(
      cafeTheme?.paperColor || franchiseTheme?.paperColor,
      DEFAULT_BRAND_THEME.paperColor
    ),
  };
}

export function buildThemeCssVars(theme?: BrandTheme | null): CSSProperties {
  const resolved = resolveEffectiveTheme(theme);
  const secondaryPrimary = darkenHex(resolved.primaryColor, 0.18);
  return {
    ["--brand-primary" as string]: hexToRgbChannels(resolved.primaryColor),
    ["--brand-primary-2" as string]: hexToRgbChannels(secondaryPrimary),
    ["--brand-accent" as string]: hexToRgbChannels(resolved.accentColor),
    ["--brand-highlight" as string]: hexToRgbChannels(resolved.highlightColor),
    ["--brand-paper" as string]: hexToRgbChannels(resolved.paperColor),
  };
}
