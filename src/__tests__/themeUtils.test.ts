import { describe, it, expect } from "vitest";
import {
  buildThemeCssVars,
  darkenHex,
  getContrastTextColor,
  hexToRgbChannels,
  normalizeHexColor,
  resolveEffectiveTheme,
  THEME_PRESETS,
} from "../utils/themeUtils";

describe("themeUtils", () => {
  it("normalizes short and valid 6-digit hex colors with safe fallbacks", () => {
    expect(normalizeHexColor("#abc", "#132043")).toBe("#aabbcc");
    expect(normalizeHexColor("#991B1B", "#132043")).toBe("#991b1b");
    expect(normalizeHexColor("not-a-hex", "#132043")).toBe("#132043");
  });

  it("converts hex colors to Tailwind CSS variable RGB channel tuples", () => {
    expect(hexToRgbChannels("#991b1b")).toBe("153 27 27");
    const vars = buildThemeCssVars({
      primaryColor: "#991b1b",
      accentColor: "#ea580c",
      highlightColor: "#fbbf24",
      paperColor: "#fffaf7",
    }) as Record<string, string>;

    expect(vars["--brand-primary"]).toBe("153 27 27");
    expect(vars["--brand-accent"]).toBe("234 88 12");
    expect(vars["--brand-highlight"]).toBe("251 191 36");
    expect(vars["--brand-paper"]).toBe("255 250 247");
  });

  it("resolves cafe overrides over franchise defaults and computes contrast text", () => {
    const resolved = resolveEffectiveTheme(
      { primaryColor: "#991b1b" },
      { primaryColor: "#132043", accentColor: "#ea580c", highlightColor: "#fbbf24" }
    );
    expect(resolved.primaryColor).toBe("#991b1b");
    expect(resolved.accentColor).toBe("#ea580c");
    expect(resolved.highlightColor).toBe("#fbbf24");

    expect(getContrastTextColor("#132043")).toBe("#ffffff");
    expect(getContrastTextColor("#f4b400")).toBe("#111827");
    expect(darkenHex("#ffffff", 0.5)).toBe("#808080");
    expect(THEME_PRESETS.length).toBeGreaterThanOrEqual(4);
  });
});
