import type {
  CustomerWelcomeConfig,
  WelcomeAnimationStyle,
  WelcomeFontPreference,
} from "../types/saas";
import { getContrastTextColor } from "./themeUtils";

export const WELCOME_ANIMATION_OPTIONS: {
  value: WelcomeAnimationStyle;
  label: string;
  description: string;
}[] = [
  {
    value: "floating_elements",
    label: "Floating Elements",
    description: "Gentle ambient orbs and soft floating cafe emblem",
  },
  {
    value: "elegant_fade",
    label: "Elegant Fade",
    description: "Refined fade-in typography with soft radial glow",
  },
  {
    value: "smooth_zoom",
    label: "Smooth Zoom",
    description: "Cinematic hero zoom entrance with crisp depth",
  },
  {
    value: "gradient_motion",
    label: "Gradient Motion",
    description: "Flowing animated multi-stop brand gradient backdrop",
  },
  {
    value: "premium_luxury",
    label: "Premium Luxury",
    description: "Metallic accent halo ring and subtle light sheen",
  },
  {
    value: "minimal",
    label: "Minimal Animation",
    description: "Clean, ultra-fast welcome card for instant entry",
  },
];

export const WELCOME_FONT_OPTIONS: { value: WelcomeFontPreference; label: string }[] = [
  { value: "display", label: "Bold Display (Oswald)" },
  { value: "serif", label: "Classic Editorial (Serif)" },
  { value: "modern", label: "Clean Modern (Sans)" },
];

export function resolveWelcomeText(template: string, cafeName: string): string {
  return (template || "Welcome to {cafe_name}").replace(/\{cafe_name\}/g, cafeName);
}

export function getWelcomeFontClass(pref?: WelcomeFontPreference): string {
  if (pref === "serif") return "font-serif";
  if (pref === "modern") return "font-body";
  return "font-display";
}

export function buildWelcomeBackdropStyle(welcome: CustomerWelcomeConfig): React.CSSProperties {
  const bg = welcome.backgroundColor || "#0b132b";
  const primary = welcome.primaryColor || "#132043";
  const secondary = welcome.secondaryColor || "#1b2b57";

  if (welcome.animationStyle === "gradient_motion") {
    return {
      backgroundColor: bg,
      backgroundImage: `linear-gradient(135deg, ${bg} 0%, ${primary} 48%, ${secondary} 100%)`,
      backgroundSize: "220% 220%",
      color: getContrastTextColor(bg),
    };
  }

  return {
    backgroundColor: bg,
    backgroundImage: `radial-gradient(circle at 20% 20%, ${primary}cc 0%, transparent 55%), radial-gradient(circle at 82% 78%, ${secondary}b3 0%, transparent 60%), linear-gradient(160deg, ${bg} 0%, ${primary} 100%)`,
    color: getContrastTextColor(bg),
  };
}
