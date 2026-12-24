import { useState, useEffect, useCallback } from "react";
import {
  fetchCafeDetailsAndSettings,
  restoreCafeWelcomeDefaults,
  updateCafeBrandingAndSettings,
  uploadCafeAsset,
} from "../../services/cafeSettingsService";
import { fetchPlatformWelcomeSettings } from "../../services/masterService";
import { THEME_PRESETS, getContrastTextColor, normalizeHexColor } from "../../utils/themeUtils";
import { WELCOME_ANIMATION_OPTIONS, WELCOME_FONT_OPTIONS } from "../../utils/welcomeUtils";
import { WelcomeScreen } from "../customer/WelcomeScreen";
import type {
  PlatformWelcomeSettings,
  WelcomeAnimationStyle,
  WelcomeFontPreference,
} from "../../types/saas";

interface Props {
  franchiseId: string;
  cafeId: string;
  advancedQrEnabled: boolean;
  welcomeFeatureEnabled?: boolean;
  onUpdated: () => Promise<void>;
}

export function CafeSettingsTab({
  franchiseId,
  cafeId,
  advancedQrEnabled,
  welcomeFeatureEnabled = true,
  onUpdated,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [address, setAddress] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [openingHours, setOpeningHours] = useState("");

  const [tagline, setTagline] = useState("");
  const [currencySymbol, setCurrencySymbol] = useState("₹");
  const [primaryColor, setPrimaryColor] = useState("#132043");
  const [secondaryColor, setSecondaryColor] = useState("#1b2b57");
  const [backgroundColor, setBackgroundColor] = useState("#0b132b");
  const [accentColor, setAccentColor] = useState("#2f5fde");
  const [highlightColor, setHighlightColor] = useState("#f4b400");
  const [paperColor, setPaperColor] = useState("#f5f6fa");

  // Animated Welcome Screen Settings
  const [welcomeEnabled, setWelcomeEnabled] = useState(true);
  const [welcomeHeading, setWelcomeHeading] = useState("Welcome to {cafe_name}");
  const [welcomeSubtitle, setWelcomeSubtitle] = useState("Freshly Prepared · Crafted For You");
  const [welcomeMessage, setWelcomeMessage] = useState(
    "Your table is ready. Explore our menu and order effortlessly from your phone."
  );
  const [welcomeLogoUrl, setWelcomeLogoUrl] = useState("");
  const [welcomeBgUrl, setWelcomeBgUrl] = useState("");
  const [fontPreference, setFontPreference] = useState<WelcomeFontPreference>("display");
  const [animationStyle, setAnimationStyle] = useState<WelcomeAnimationStyle>("floating_elements");
  const [animationDuration, setAnimationDuration] = useState<number>(2.8);
  const [showWelcomePreview, setShowWelcomePreview] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [platformPolicy, setPlatformPolicy] = useState<PlatformWelcomeSettings | null>(null);
  const [franchiseBranding, setFranchiseBranding] = useState<Record<string, unknown>>({});

  const [qrHeadline, setQrHeadline] = useState("");
  const [qrSubheadline, setQrSubheadline] = useState("");
  const [qrFooterText, setQrFooterText] = useState("");
  const [existingQrCardConfig, setExistingQrCardConfig] = useState<Record<string, unknown>>({});
  const [soundAlarmEnabled, setSoundAlarmEnabled] = useState(true);
  const [allowWhatsapp, setAllowWhatsapp] = useState(true);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [{ cafe, settings, franchiseBranding: fb }, wPolicy] = await Promise.all([
        fetchCafeDetailsAndSettings(cafeId),
        fetchPlatformWelcomeSettings(),
      ]);
      setPlatformPolicy(wPolicy);
      setFranchiseBranding(fb || {});
      setName(cafe.name);
      setLogoUrl(cafe.logo_url || "");
      setAddress(cafe.address || "");
      setContactNumber(cafe.contact_number || "");
      setWhatsappNumber(cafe.whatsapp_number || "");
      setOpeningHours(cafe.opening_hours || "");
      setTagline(settings.tagline);
      setCurrencySymbol(settings.currency_symbol);
      setPrimaryColor(normalizeHexColor(settings.primary_color, "#132043"));
      setSecondaryColor(normalizeHexColor(settings.secondary_color, "#1b2b57"));
      setBackgroundColor(normalizeHexColor(settings.background_color, "#0b132b"));
      setAccentColor(normalizeHexColor(settings.accent_color, "#2f5fde"));
      setHighlightColor(normalizeHexColor(settings.highlight_color, "#f4b400"));
      const qrCfg = (settings.qr_card_config || {}) as Record<string, unknown>;
      setExistingQrCardConfig(qrCfg);
      setPaperColor(
        normalizeHexColor(qrCfg.paper_color as string | undefined, "#f5f6fa")
      );
      setWelcomeEnabled(settings.welcome_enabled !== false);
      setWelcomeHeading(settings.welcome_heading || "Welcome to {cafe_name}");
      setWelcomeSubtitle(settings.welcome_subtitle || "Freshly Prepared · Crafted For You");
      setWelcomeMessage(
        settings.welcome_message ||
          "Your table is ready. Explore our menu and order effortlessly from your phone."
      );
      setWelcomeLogoUrl(settings.welcome_logo_url || "");
      setWelcomeBgUrl(settings.welcome_background_image_url || "");
      setFontPreference((settings.font_preference as WelcomeFontPreference) || "display");
      setAnimationStyle((settings.animation_style as WelcomeAnimationStyle) || "floating_elements");
      setAnimationDuration(Number(settings.animation_duration) || 2.8);
      setQrHeadline(settings.qr_headline);
      setQrSubheadline(settings.qr_subheadline);
      setQrFooterText(
        settings.qr_footer_text === "Scan to Order on WhatsApp" ? "Scan to Order" : settings.qr_footer_text
      );
      setSoundAlarmEnabled(settings.sound_alarm_enabled);
      setAllowWhatsapp(settings.customer_settings?.allow_whatsapp_dispatch !== false);
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Failed to load cafe settings." });
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const masterAllowsCustom = platformPolicy?.allow_cafe_customization !== false;
  const franchiseAllowsCustom = franchiseBranding?.allow_cafe_welcome_customization !== false;
  const canCustomizeWelcome = welcomeFeatureEnabled && masterAllowsCustom && franchiseAllowsCustom;
  const globalOrFranchiseDisabled =
    !welcomeFeatureEnabled ||
    platformPolicy?.welcome_enabled === false ||
    franchiseBranding?.welcome_enabled === false;

  const masterAllowedStyles = platformPolicy?.allowed_animation_styles ?? [
    "elegant_fade",
    "smooth_zoom",
    "floating_elements",
    "gradient_motion",
    "premium_luxury",
    "minimal",
  ];
  const franchiseAllowedRaw = Array.isArray(franchiseBranding?.allowed_animation_styles)
    ? (franchiseBranding.allowed_animation_styles as WelcomeAnimationStyle[])
    : masterAllowedStyles;
  const permittedAnimStyles = masterAllowedStyles.filter((s) => franchiseAllowedRaw.includes(s));
  const maxDurationCap = platformPolicy?.max_duration_seconds ?? 6;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const res = await uploadCafeAsset({ franchiseId, cafeId, folder: "logo", file });
      if (res.success && res.publicUrl) {
        setLogoUrl(res.publicUrl);
      } else {
        setFeedback({ type: "error", message: res.error || "Logo upload failed." });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    setFeedback(null);
    try {
      const res = await uploadCafeAsset({ franchiseId, cafeId, folder: "welcome", file });
      if (res.success && res.publicUrl) {
        setWelcomeBgUrl(res.publicUrl);
      } else {
        setFeedback({ type: "error", message: res.error || "Cover background upload failed." });
      }
    } finally {
      setUploadingBg(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setRestoring(true);
    setFeedback(null);
    const res = await restoreCafeWelcomeDefaults(cafeId);
    setRestoring(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not restore default welcome settings." });
      return;
    }
    setFeedback({ type: "success", message: "Restored Franchise/Master default welcome & theme settings." });
    await loadSettings();
    await onUpdated();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const safeAnim = permittedAnimStyles.includes(animationStyle)
      ? animationStyle
      : permittedAnimStyles[0] || "minimal";
    const res = await updateCafeBrandingAndSettings(
      cafeId,
      {
        name: name.trim(),
        logo_url: logoUrl.trim() || null,
        address: address.trim() || null,
        contact_number: contactNumber.trim() || null,
        whatsapp_number: whatsappNumber.trim() || null,
        opening_hours: openingHours.trim() || null,
      },
      {
        tagline: tagline.trim(),
        currency_symbol: currencySymbol.trim() || "₹",
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        background_color: backgroundColor,
        accent_color: accentColor,
        highlight_color: highlightColor,
        qr_card_config: { ...existingQrCardConfig, paper_color: paperColor },
        ...(canCustomizeWelcome
          ? {
              welcome_enabled: welcomeEnabled,
              welcome_custom_override: true,
              welcome_heading: welcomeHeading.trim() || "Welcome to {cafe_name}",
              welcome_subtitle: welcomeSubtitle.trim(),
              welcome_message: welcomeMessage.trim(),
              welcome_logo_url: welcomeLogoUrl.trim() || null,
              welcome_background_image_url: welcomeBgUrl.trim() || null,
              font_preference: fontPreference,
              animation_style: safeAnim,
              animation_duration: Math.min(Math.max(Number(animationDuration) || 2.8, 1), maxDurationCap),
            }
          : {}),
        ...(advancedQrEnabled
          ? {
              qr_headline: qrHeadline.trim(),
              qr_subheadline: qrSubheadline.trim(),
              qr_footer_text: qrFooterText.trim() || "Scan to Order",
            }
          : {}),
        sound_alarm_enabled: soundAlarmEnabled,
        customer_settings: {
          allow_whatsapp_dispatch: allowWhatsapp,
          show_veg_filter: true,
          require_customer_phone: true,
        },
      }
    );
    setSaving(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not save cafe settings." });
    } else {
      setFeedback({ type: "success", message: "Cafe branding and settings saved." });
      await onUpdated();
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-xs font-semibold text-slate-400">Loading cafe settings...</div>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="font-display text-base font-bold text-navy">Cafe Profile & WhatsApp</h3>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Cafe Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Logo URL or Upload</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <label className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
                {uploading ? "..." : "Upload"}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">WhatsApp Number</label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="919876543210"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Contact Phone</label>
              <input
                type="text"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Opening Hours</label>
            <input
              type="text"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              placeholder="09:00 AM - 11:00 PM"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Address</label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="font-display text-base font-bold text-navy">Cafe Theme, QR & Operations</h3>
          <div>
            <div className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">
              Quick Theme Presets (Applies to Customer Menu, Cafe Portal & QR Cards)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(preset.primaryColor);
                    setAccentColor(preset.accentColor);
                    setHighlightColor(preset.highlightColor);
                    setPaperColor(preset.paperColor);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/10"
                    style={{ backgroundColor: preset.primaryColor }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Primary</label>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
              <div className="mt-1 font-mono text-[10px] text-slate-400">{primaryColor}</div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Accent</label>
              <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
              <div className="mt-1 font-mono text-[10px] text-slate-400">{accentColor}</div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Highlight</label>
              <input type="color" value={highlightColor} onChange={(e) => setHighlightColor(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
              <div className="mt-1 font-mono text-[10px] text-slate-400">{highlightColor}</div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Surface</label>
              <input type="color" value={paperColor} onChange={(e) => setPaperColor(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
              <div className="mt-1 font-mono text-[10px] text-slate-400">{paperColor}</div>
            </div>
          </div>

          <div
            className="rounded-xl border border-slate-200 p-3 space-y-2"
            style={{ backgroundColor: paperColor }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Live Cafe Theme Preview
            </div>
            <div
              className="flex items-center justify-between rounded-lg px-3 py-2 text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <div>
                <div className="font-display text-sm font-bold uppercase">{name || "Cafe Name"}</div>
                <div className="text-[10px] opacity-80">{tagline || "Scan · Order · Enjoy"}</div>
              </div>
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: highlightColor, color: getContrastTextColor(highlightColor) }}
              >
                Table 1
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Action Buttons & Tabs</span>
              <span
                className="rounded-lg px-2.5 py-1 text-[10px] font-bold text-white"
                style={{ backgroundColor: accentColor }}
              >
                Order Now
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Currency Symbol</label>
              <input
                type="text"
                maxLength={4}
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-bold"
              />
            </div>
          </div>

          {advancedQrEnabled ? (
            <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/40 p-3">
              <div className="text-[11px] font-bold uppercase text-blueink">QR Card Customization</div>
              <input
                type="text"
                value={qrHeadline}
                onChange={(e) => setQrHeadline(e.target.value)}
                placeholder="ORDER FROM YOUR TABLE"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={qrSubheadline}
                onChange={(e) => setQrSubheadline(e.target.value)}
                placeholder="GOOD FOOD · GREAT VIBES"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={qrFooterText}
                onChange={(e) => setQrFooterText(e.target.value)}
                placeholder="Scan to Order"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-500">
              Advanced QR card text customization requires Standard Model or higher.
            </div>
          )}

          <label className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs font-bold text-slate-700">
            <span>Enable New Order Audio Alarm</span>
            <input
              type="checkbox"
              checked={soundAlarmEnabled}
              onChange={(e) => setSoundAlarmEnabled(e.target.checked)}
              className="h-4 w-4"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs font-bold text-slate-700">
            <span>Allow Customer WhatsApp Dispatch</span>
            <input
              type="checkbox"
              checked={allowWhatsapp}
              onChange={(e) => setAllowWhatsapp(e.target.checked)}
              className="h-4 w-4"
            />
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-navy">
              Animated QR Welcome Screen Customization
            </h3>
            <p className="text-xs text-slate-500">
              Shown when customers scan a table QR code before transitioning smoothly into your menu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPreviewKey((k) => k + 1);
                setShowWelcomePreview(true);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-navy hover:bg-slate-100"
            >
              ✨ Preview Welcome Screen
            </button>
            {canCustomizeWelcome && (
              <button
                type="button"
                disabled={restoring}
                onClick={handleRestoreDefaults}
                className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                {restoring ? "Restoring..." : "Restore Default Settings"}
              </button>
            )}
          </div>
        </div>

        {globalOrFranchiseDisabled && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
            Welcome Screen is currently disabled at the Master Admin, Franchise, or Plan level.
          </div>
        )}

        {!canCustomizeWelcome && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
            Individual cafe welcome customization is locked by Franchise or Master Admin policy. Your QR links use the inherited Franchise/Platform defaults.
          </div>
        )}

        <fieldset disabled={!canCustomizeWelcome} className="space-y-4 disabled:opacity-60">
          <label className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs font-bold text-navy">
            <span>Enable Welcome Screen on QR Scan</span>
            <input
              type="checkbox"
              checked={welcomeEnabled}
              onChange={(e) => setWelcomeEnabled(e.target.checked)}
              className="h-4 w-4"
            />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                  Welcome Heading (supports {"{cafe_name}"})
                </label>
                <input
                  type="text"
                  value={welcomeHeading}
                  onChange={(e) => setWelcomeHeading(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Welcome Subtitle</label>
                <input
                  type="text"
                  value={welcomeSubtitle}
                  onChange={(e) => setWelcomeSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Welcome Message</label>
                <textarea
                  rows={2}
                  value={welcomeMessage}
                  onChange={(e) => setWelcomeMessage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Animation Style</label>
                  <select
                    value={animationStyle}
                    onChange={(e) => setAnimationStyle(e.target.value as WelcomeAnimationStyle)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  >
                    {WELCOME_ANIMATION_OPTIONS.filter((o) => permittedAnimStyles.includes(o.value)).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Font Style</label>
                  <select
                    value={fontPreference}
                    onChange={(e) => setFontPreference(e.target.value as WelcomeFontPreference)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  >
                    {WELCOME_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                  Welcome Duration: {Math.min(animationDuration, maxDurationCap)}s (Max {maxDurationCap}s)
                </label>
                <input
                  type="range"
                  min={1}
                  max={maxDurationCap}
                  step={0.2}
                  value={Math.min(animationDuration, maxDurationCap)}
                  onChange={(e) => setAnimationDuration(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Secondary Color</label>
                  <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 cursor-pointer" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Backdrop Dark Color</label>
                  <input type="color" value={backgroundColor} onChange={(e) => setBackgroundColor(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 cursor-pointer" />
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                    Welcome Logo Override (optional)
                  </label>
                  <input
                    type="url"
                    placeholder="Defaults to Cafe Logo"
                    value={welcomeLogoUrl}
                    onChange={(e) => setWelcomeLogoUrl(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                    Cover Background Image (optional)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      placeholder="https://..."
                      value={welcomeBgUrl}
                      onChange={(e) => setWelcomeBgUrl(e.target.value)}
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <label className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200 whitespace-nowrap">
                      {uploadingBg ? "..." : "Upload"}
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleBgUpload} className="hidden" />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </fieldset>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-blueink px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? "Saving Settings..." : "Save Cafe Settings"}
        </button>
      </div>

      {showWelcomePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md space-y-3 rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-navy">
                Live Welcome Screen Preview — {name || "Cafe"}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewKey((k) => k + 1)}
                  className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blueink"
                >
                  ↻ Replay
                </button>
                <button
                  type="button"
                  onClick={() => setShowWelcomePreview(false)}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600"
                >
                  Close ✕
                </button>
              </div>
            </div>
            <WelcomeScreen
              key={previewKey}
              cafeName={name || "Cafe"}
              tableNumber={4}
              welcome={{
                enabled: true,
                heading: welcomeHeading,
                subtitle: welcomeSubtitle,
                message: welcomeMessage,
                logoUrl: welcomeLogoUrl || logoUrl || null,
                backgroundImageUrl: welcomeBgUrl || null,
                primaryColor,
                secondaryColor,
                backgroundColor,
                accentColor,
                highlightColor,
                fontPreference,
                animationStyle,
                durationSeconds: Math.min(animationDuration, maxDurationCap),
              }}
              previewMode={true}
              onComplete={() => {}}
            />
          </div>
        </div>
      )}
    </form>
  );
}
