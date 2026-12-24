import { useState, useEffect, useCallback, useMemo } from "react";
import { PortalLayout, type NavItem } from "../../components/layout/PortalLayout";
import {
  fetchFranchiseAnalytics,
  fetchFranchiseCafes,
  saveCafe,
  updateCafeStatus,
  updateFranchiseBranding,
} from "../../services/franchiseService";
import { fetchPlatformWelcomeSettings } from "../../services/masterService";
import { invokeUserProvisioning, logoutAdmin } from "../../services/authService";
import { THEME_PRESETS, getContrastTextColor, normalizeHexColor } from "../../utils/themeUtils";
import { WELCOME_ANIMATION_OPTIONS, WELCOME_FONT_OPTIONS } from "../../utils/welcomeUtils";
import { WelcomeScreen } from "../../components/customer/WelcomeScreen";
import { ConfirmModal } from "../../components/ui/ConfirmModal";
import { SpotlightCard } from "../../components/ui/SpotlightCard";
import { useToast } from "../../components/ui/ToastProvider";
import type {
  AuthContextResponse,
  CafeRecord,
  EntityStatus,
  FranchiseAnalyticsResponse,
  PlatformWelcomeSettings,
  WelcomeAnimationStyle,
  WelcomeFontPreference,
} from "../../types/saas";

interface Props {
  authContext: AuthContextResponse;
  onRefreshAuth?: () => Promise<void>;
  onLoggedOut: () => void;
}

type FranchiseTab = "overview" | "cafes" | "reports" | "theme";

const CONFIGURABLE_CAFE_MODULES = [
  { key: "qr_ordering", label: "QR Ordering" },
  { key: "menu_management", label: "Menu Management" },
  { key: "order_management", label: "Order Management" },
  { key: "rewards", label: "Loyalty Rewards" },
  { key: "sales_reports", label: "Sales Reports" },
  { key: "advanced_qr_customization", label: "Advanced QR Customization" },
  { key: "staff_management", label: "Staff Management" },
  { key: "welcome_screen", label: "QR Welcome Screen" },
];

export function FranchiseDashboardPage({ authContext, onRefreshAuth, onLoggedOut }: Props) {
  const franchise = authContext.franchises?.[0];
  const [activeTab, setActiveTab] = useState<FranchiseTab>("overview");
  const [analytics, setAnalytics] = useState<FranchiseAnalyticsResponse | null>(null);
  const [cafes, setCafes] = useState<CafeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [cafeSearch, setCafeSearch] = useState("");
  const [cafeStatusFilter, setCafeStatusFilter] = useState<"ALL" | EntityStatus>("ALL");

  // Franchise Theme State
  const [fPrimary, setFPrimary] = useState(() =>
    normalizeHexColor(franchise?.branding_config?.primary_color, "#132043")
  );
  const [fAccent, setFAccent] = useState(() =>
    normalizeHexColor(franchise?.branding_config?.accent_color, "#2f5fde")
  );
  const [fHighlight, setFHighlight] = useState(() =>
    normalizeHexColor(franchise?.branding_config?.highlight_color, "#f4b400")
  );
  const [fPaper, setFPaper] = useState(() =>
    normalizeHexColor(franchise?.branding_config?.paper_color, "#f5f6fa")
  );
  const [fTagline, setFTagline] = useState(() => franchise?.branding_config?.tagline || "Scan · Order · Enjoy");
  const [fLogoUrl, setFLogoUrl] = useState(() => franchise?.logo_url || "");

  // Franchise Welcome Governance & Defaults State
  const [platformPolicy, setPlatformPolicy] = useState<PlatformWelcomeSettings | null>(null);
  const [fSecondary, setFSecondary] = useState(() =>
    normalizeHexColor(franchise?.branding_config?.secondary_color, "#1b2b57")
  );
  const [fBgColor, setFBgColor] = useState(() =>
    normalizeHexColor(franchise?.branding_config?.background_color, "#0b132b")
  );
  const [fWelcomeEnabled, setFWelcomeEnabled] = useState(
    () => franchise?.branding_config?.welcome_enabled !== false
  );
  const [fAllowCafeCustom, setFAllowCafeCustom] = useState(
    () => franchise?.branding_config?.allow_cafe_welcome_customization !== false
  );
  const [fAllowedAnims, setFAllowedAnims] = useState<WelcomeAnimationStyle[]>(() =>
    Array.isArray(franchise?.branding_config?.allowed_animation_styles) &&
    franchise.branding_config.allowed_animation_styles.length > 0
      ? franchise.branding_config.allowed_animation_styles
      : ["elegant_fade", "smooth_zoom", "floating_elements", "gradient_motion", "premium_luxury", "minimal"]
  );
  const [fWelcomeHeading, setFWelcomeHeading] = useState(
    () => franchise?.branding_config?.welcome_heading || "Welcome to {cafe_name}"
  );
  const [fWelcomeSubtitle, setFWelcomeSubtitle] = useState(
    () => franchise?.branding_config?.welcome_subtitle || "Freshly Prepared · Crafted For You"
  );
  const [fWelcomeMessage, setFWelcomeMessage] = useState(
    () =>
      franchise?.branding_config?.welcome_message ||
      "Your table is ready. Explore our menu and order effortlessly from your phone."
  );
  const [fWelcomeAnim, setFWelcomeAnim] = useState<WelcomeAnimationStyle>(
    () => franchise?.branding_config?.welcome_animation_style || "floating_elements"
  );
  const [fWelcomeDur, setFWelcomeDur] = useState<number>(
    () => Number(franchise?.branding_config?.welcome_duration_seconds) || 2.8
  );
  const [fFontPref, setFFontPref] = useState<WelcomeFontPreference>(
    () => franchise?.branding_config?.font_preference || "display"
  );
  const [showWelcomePreview, setShowWelcomePreview] = useState(false);

  const [editingCafe, setEditingCafe] = useState<CafeRecord | "new" | null>(null);
  const [cName, setCName] = useState("");
  const [cCode, setCCode] = useState("");
  const [cPublicCode, setCPublicCode] = useState("");
  const [cAddress, setCAddress] = useState("");
  const [cContact, setCContact] = useState("");
  const [cWhatsapp, setCWhatsapp] = useState("");
  const [cHours, setCHours] = useState("09:00 AM - 11:00 PM");
  const [cPrimary, setCPrimary] = useState("#132043");
  const [cAccent, setCAccent] = useState("#2f5fde");
  const [cHighlight, setCHighlight] = useState("#f4b400");
  const [cFeatures, setCFeatures] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [confirmArchiveCafe, setConfirmArchiveCafe] = useState<CafeRecord | null>(null);
  const [adminResetTarget, setAdminResetTarget] = useState<{
    cafeId: string;
    userId: string;
    email: string;
  } | null>(null);
  const [adminResetPassword, setAdminResetPassword] = useState("");
  const [adminSuspendTarget, setAdminSuspendTarget] = useState<{
    cafeId: string;
    userId: string;
    email: string;
    nextActive: boolean;
  } | null>(null);
  const toast = useToast();

  const [adminTargetCafe, setAdminTargetCafe] = useState<CafeRecord | null>(null);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminPass, setAdminPass] = useState("");

  const loadAll = useCallback(async () => {
    if (!franchise) return;
    setLoading(true);
    try {
      const [ana, cafeList, wPolicy] = await Promise.all([
        fetchFranchiseAnalytics(franchise.franchise_id),
        fetchFranchiseCafes(franchise.franchise_id),
        fetchPlatformWelcomeSettings(),
      ]);
      setAnalytics(ana);
      setCafes(cafeList);
      setPlatformPolicy(wPolicy);
    } catch (err) {
      setFeedback({ type: "error", message: err instanceof Error ? err.message : "Failed to load franchise data." });
    } finally {
      setLoading(false);
    }
  }, [franchise]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredCafes = useMemo(() => {
    return cafes.filter((c) => {
      if (cafeStatusFilter !== "ALL" && c.status !== cafeStatusFilter) return false;
      if (cafeSearch.trim()) {
        const q = cafeSearch.trim().toLowerCase();
        if (
          !c.name.toLowerCase().includes(q) &&
          !c.cafe_code.toLowerCase().includes(q) &&
          !c.public_code.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [cafes, cafeSearch, cafeStatusFilter]);

  if (!franchise) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center">
        <div className="max-w-md rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="font-display text-lg font-bold text-navy">No Active Franchise Assigned</h2>
          <p className="mt-2 text-xs text-slate-500">Contact Master Admin to activate your franchise membership.</p>
          <button onClick={() => logoutAdmin().then(onLoggedOut)} className="mt-4 rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white">
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const openCafeForm = (c: CafeRecord | "new") => {
    setEditingCafe(c);
    if (c === "new") {
      setCName("");
      setCCode("");
      setCPublicCode("");
      setCAddress("");
      setCContact("");
      setCWhatsapp("");
      setCHours("09:00 AM - 11:00 PM");
      setCPrimary(fPrimary);
      setCAccent(fAccent);
      setCHighlight(fHighlight);
      setCFeatures({ ...franchise.features });
    } else {
      setCName(c.name);
      setCCode(c.cafe_code);
      setCPublicCode(c.public_code);
      setCAddress(c.address || "");
      setCContact(c.contact_number || "");
      setCWhatsapp(c.whatsapp_number || "");
      setCHours(c.opening_hours || "09:00 AM - 11:00 PM");
      setCPrimary(normalizeHexColor(c.cafe_settings?.primary_color, fPrimary));
      setCAccent(normalizeHexColor(c.cafe_settings?.accent_color, fAccent));
      setCHighlight(normalizeHexColor(c.cafe_settings?.highlight_color, fHighlight));
      setCFeatures({ ...franchise.features, ...(c.feature_config || {}) });
    }
  };

  const handleSaveFranchiseTheme = async (applyToCafes: boolean) => {
    setBusy(true);
    setFeedback(null);
    const maxDur = platformPolicy?.max_duration_seconds ?? 6;
    const masterStyles = platformPolicy?.allowed_animation_styles ?? [
      "elegant_fade",
      "smooth_zoom",
      "floating_elements",
      "gradient_motion",
      "premium_luxury",
      "minimal",
    ];
    const intersectedStyles = fAllowedAnims.filter((s) => masterStyles.includes(s));

    const res = await updateFranchiseBranding({
      franchiseId: franchise.franchise_id,
      brandingConfig: {
        primary_color: fPrimary,
        secondary_color: fSecondary,
        background_color: fBgColor,
        accent_color: fAccent,
        highlight_color: fHighlight,
        paper_color: fPaper,
        tagline: fTagline.trim() || "Scan · Order · Enjoy",
        welcome_enabled: fWelcomeEnabled,
        allow_cafe_welcome_customization: fAllowCafeCustom,
        allowed_animation_styles: intersectedStyles.length > 0 ? intersectedStyles : [masterStyles[0] || "minimal"],
        welcome_heading: fWelcomeHeading.trim() || "Welcome to {cafe_name}",
        welcome_subtitle: fWelcomeSubtitle.trim() || "Freshly Prepared · Crafted For You",
        welcome_message:
          fWelcomeMessage.trim() || "Your table is ready. Explore our menu and order effortlessly from your phone.",
        font_preference: fFontPref,
        welcome_animation_style: fWelcomeAnim,
        welcome_duration_seconds: Math.min(Math.max(fWelcomeDur, 1), maxDur),
      },
      logoUrl: fLogoUrl.trim() || null,
      applyToCafes,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not update franchise theme." });
      return;
    }
    setFeedback({
      type: "success",
      message: applyToCafes
        ? "Franchise theme saved and applied to all cafes under this franchise."
        : "Franchise theme & branding saved.",
    });
    if (onRefreshAuth) await onRefreshAuth();
    await loadAll();
  };

  const handleSaveCafe = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await saveCafe({
      id: editingCafe !== "new" && editingCafe ? editingCafe.id : undefined,
      franchise_id: franchise.franchise_id,
      name: cName,
      cafe_code: cCode,
      public_code: cPublicCode,
      address: cAddress,
      contact_number: cContact,
      whatsapp_number: cWhatsapp,
      opening_hours: cHours,
      feature_config: cFeatures,
      allowedFranchiseFeatures: franchise.features,
      branding: {
        primary_color: cPrimary,
        accent_color: cAccent,
        highlight_color: cHighlight,
      },
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not save cafe." });
      return;
    }
    setEditingCafe(null);
    setFeedback({ type: "success", message: "Cafe saved successfully." });
    await loadAll();
  };

  const handleAssignCafeAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTargetCafe) return;
    setBusy(true);
    setFeedback(null);
    const res = await invokeUserProvisioning({
      action: "create_cafe_admin",
      cafeId: adminTargetCafe.id,
      email: adminEmail,
      password: adminPass,
      fullName: adminName,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not assign Cafe Admin." });
      return;
    }
    setAdminTargetCafe(null);
    setAdminEmail("");
    setAdminName("");
    setAdminPass("");
    setFeedback({ type: "success", message: `Cafe Admin assigned (${res.email}).` });
    await loadAll();
  };

  const navItems: NavItem[] = [
    { id: "overview", label: "Franchise Overview", icon: "📊" },
    { id: "cafes", label: "My Cafes", icon: "☕", badge: cafes.filter((c) => c.status !== "ARCHIVED").length },
    ...(franchise.features.multi_cafe_reporting
      ? [{ id: "reports", label: "Multi-Cafe Reports", icon: "📈" }]
      : []),
    { id: "theme", label: "Theme & Branding", icon: "🎨" },
  ];

  return (
    <PortalLayout
      title={franchise.name}
      subtitle={`${franchise.model_name} • Max ${franchise.max_cafes} Cafes`}
      roleLabel="Level 2 • Franchise Admin"
      userEmail={authContext.user?.email || ""}
      logoUrl={fLogoUrl || franchise.logo_url}
      theme={{
        primaryColor: fPrimary,
        accentColor: fAccent,
        highlightColor: fHighlight,
        paperColor: fPaper,
      }}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as FranchiseTab)}
      onLogout={async () => {
        await logoutAdmin();
        onLoggedOut();
      }}
      headerActions={
        <button
          onClick={loadAll}
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
        >
          🔄 Refresh
        </button>
      }
    >
      {feedback && (
        <div
          className={`mb-4 rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="font-bold">✕</button>
        </div>
      )}

      {loading && !analytics ? (
        <div className="py-16 text-center text-sm font-semibold text-slate-400">
          Loading Franchise Dashboard...
        </div>
      ) : activeTab === "overview" && analytics ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Cafes</div>
              <div className="kpi-value mt-1 text-2xl font-black text-navy">
                {analytics.summary.totalCafes} / {franchise.max_cafes}
              </div>
              <div className="text-[11px] text-slate-500">{analytics.summary.activeCafes} active</div>
            </SpotlightCard>
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Total Orders</div>
              <div className="kpi-value mt-1 text-2xl font-black text-blueink">{analytics.summary.totalOrders}</div>
              <div className="text-[11px] text-slate-500">Across your cafes</div>
            </SpotlightCard>
            <SpotlightCard
              spotlightColor="rgba(16, 185, 129, 0.14)"
              className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm"
            >
              <div className="text-[11px] font-bold uppercase text-emerald-800">Today's Sales</div>
              <div className="kpi-value mt-1 text-2xl font-black text-emerald-700">
                ₹{Number(analytics.summary.dailySales).toLocaleString("en-IN")}
              </div>
            </SpotlightCard>
            <SpotlightCard
              spotlightColor="rgba(99, 102, 241, 0.14)"
              className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm"
            >
              <div className="text-[11px] font-bold uppercase text-indigo-800">30-Day Sales</div>
              <div className="kpi-value mt-1 text-2xl font-black text-indigo-700">
                ₹{Number(analytics.summary.monthlySales).toLocaleString("en-IN")}
              </div>
            </SpotlightCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-navy mb-3">Cafe-Wise Performance</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {analytics.cafes.map((c) => (
                  <div key={c.cafeId} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-bold text-navy">{c.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {c.cafeCode} • {c.activeOrders} active • {c.totalOrders} total orders
                      </div>
                    </div>
                    <div className="font-black text-emerald-700 text-sm">
                      ₹{Number(c.totalSales).toLocaleString("en-IN")}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-navy mb-3">Most Popular Items</h2>
              {analytics.popularItems.length === 0 ? (
                <p className="text-xs text-slate-400">No orders recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {analytics.popularItems.map((item, idx) => (
                    <div key={item.itemName} className="flex items-center justify-between py-2.5">
                      <span>
                        <strong className="text-slate-400 mr-2">#{idx + 1}</strong>
                        <strong className="text-navy">{item.itemName}</strong>
                      </span>
                      <span className="font-semibold text-slate-600">
                        {item.totalQuantity} sold • ₹{Number(item.totalRevenue).toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : activeTab === "cafes" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                placeholder="Search cafes..."
                value={cafeSearch}
                onChange={(e) => setCafeSearch(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-56"
              />
              <select
                value={cafeStatusFilter}
                onChange={(e) => setCafeStatusFilter(e.target.value as any)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <button
              disabled={cafes.filter((c) => c.status !== "ARCHIVED").length >= franchise.max_cafes}
              onClick={() => openCafeForm("new")}
              className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              + Create Cafe
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredCafes.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold text-navy">{c.name}</h3>
                    <div className="text-xs text-slate-500 font-mono">
                      Code: {c.cafe_code} • URL Slug: /menu/{c.public_code}/...
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      c.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-2">
                  <div className="font-bold text-slate-600">Cafe Admin(s):</div>
                  {c.admin_members && c.admin_members.length > 0 ? (
                    c.admin_members.map((adm) => (
                      <div key={adm.user_id} className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-navy">{adm.full_name}</span>{" "}
                          <span className="text-slate-500">({adm.email})</span>
                          {!adm.is_active && (
                            <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              Suspended
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAdminResetTarget({ cafeId: c.id, userId: adm.user_id, email: adm.email });
                              setAdminResetPassword("");
                            }}
                            className="rounded-md border border-blue-200 bg-white px-2 py-1 text-[11px] font-semibold text-blueink hover:bg-blue-50"
                          >
                            Reset PW
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAdminSuspendTarget({
                                cafeId: c.id,
                                userId: adm.user_id,
                                email: adm.email,
                                nextActive: !adm.is_active,
                              })
                            }
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                              adm.is_active
                                ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                                : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {adm.is_active ? "Suspend" : "Activate"}
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-400">No Cafe Admin assigned yet.</span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={() => openCafeForm(c)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50"
                  >
                    Edit & Features
                  </button>
                  <button
                    onClick={() => setAdminTargetCafe(c)}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blueink hover:bg-blue-100"
                  >
                    + Assign Cafe Admin
                  </button>
                  {c.status === "ACTIVE" ? (
                    <button
                      onClick={async () => {
                        const res = await updateCafeStatus(c.id, franchise.franchise_id, "INACTIVE");
                        if (!res.success) {
                          setFeedback({ type: "error", message: res.error || "Could not deactivate cafe." });
                          return;
                        }
                        await loadAll();
                      }}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800"
                    >
                      Deactivate
                    </button>
                  ) : c.status !== "ARCHIVED" ? (
                    <button
                      onClick={async () => {
                        const res = await updateCafeStatus(c.id, franchise.franchise_id, "ACTIVE");
                        if (!res.success) {
                          setFeedback({ type: "error", message: res.error || "Could not activate cafe." });
                          return;
                        }
                        await loadAll();
                      }}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700"
                    >
                      Activate
                    </button>
                  ) : null}
                  {c.status !== "ARCHIVED" && (
                    <button
                      onClick={() => setConfirmArchiveCafe(c)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === "reports" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-navy mb-4">Consolidated Multi-Cafe Report</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Cafe Name</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Active Orders</th>
                  <th className="px-4 py-3 text-right">Total Orders</th>
                  <th className="px-4 py-3 text-right">Net Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(analytics?.cafes || []).map((c) => (
                  <tr key={c.cafeId}>
                    <td className="px-4 py-3 font-bold text-navy">{c.name}</td>
                    <td className="px-4 py-3 font-mono">{c.cafeCode}</td>
                    <td className="px-4 py-3">{c.status}</td>
                    <td className="px-4 py-3 text-right">{c.activeOrders}</td>
                    <td className="px-4 py-3 text-right">{c.totalOrders}</td>
                    <td className="px-4 py-3 text-right font-black text-emerald-700">
                      ₹{Number(c.totalSales).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-navy">Franchise Theme & Branding</h2>
              <p className="text-xs text-slate-500">
                Customize your Franchise Portal appearance and set the default theme inherited by new cafes.
              </p>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">Theme Presets</div>
              <div className="flex flex-wrap gap-1.5">
                {THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setFPrimary(preset.primaryColor);
                      setFAccent(preset.accentColor);
                      setFHighlight(preset.highlightColor);
                      setFPaper(preset.paperColor);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ backgroundColor: preset.primaryColor }} />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Primary</label>
                <input type="color" value={fPrimary} onChange={(e) => setFPrimary(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
                <div className="mt-1 font-mono text-[10px] text-slate-400">{fPrimary}</div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Accent</label>
                <input type="color" value={fAccent} onChange={(e) => setFAccent(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
                <div className="mt-1 font-mono text-[10px] text-slate-400">{fAccent}</div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Highlight</label>
                <input type="color" value={fHighlight} onChange={(e) => setFHighlight(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
                <div className="mt-1 font-mono text-[10px] text-slate-400">{fHighlight}</div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Surface</label>
                <input type="color" value={fPaper} onChange={(e) => setFPaper(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 cursor-pointer" />
                <div className="mt-1 font-mono text-[10px] text-slate-400">{fPaper}</div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Default Tagline</label>
                <input
                  type="text"
                  value={fTagline}
                  onChange={(e) => setFTagline(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Franchise Logo URL</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={fLogoUrl}
                  onChange={(e) => setFLogoUrl(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveFranchiseTheme(false)}
                className="rounded-xl bg-navy px-4 py-2.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save Franchise Theme & Welcome"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveFranchiseTheme(true)}
                className="rounded-xl bg-blueink px-4 py-2.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                Save & Apply Theme to All Cafes
              </button>
              <button
                type="button"
                onClick={() => setShowWelcomePreview(true)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-navy hover:bg-slate-100"
              >
                ✨ Preview Welcome Screen
              </button>
            </div>

            {/* Franchise Welcome Screen Governance & Defaults */}
            <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-navy">
                  Franchise Welcome Screen Defaults & Governance
                </h3>
                {platformPolicy && !platformPolicy.welcome_enabled && (
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                    Disabled Globally by Master Admin
                  </span>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-bold text-slate-700">
                  <span>Enable Welcome Screen</span>
                  <input
                    type="checkbox"
                    checked={fWelcomeEnabled}
                    onChange={(e) => setFWelcomeEnabled(e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-bold text-slate-700">
                  <span>Allow Cafe Overrides</span>
                  <input
                    type="checkbox"
                    disabled={platformPolicy?.allow_cafe_customization === false}
                    checked={platformPolicy?.allow_cafe_customization !== false && fAllowCafeCustom}
                    onChange={(e) => setFAllowCafeCustom(e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Welcome Secondary</label>
                  <input type="color" value={fSecondary} onChange={(e) => setFSecondary(e.target.value)} className="h-9 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Welcome Backdrop</label>
                  <input type="color" value={fBgColor} onChange={(e) => setFBgColor(e.target.value)} className="h-9 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                    Default Heading ({"{cafe_name}"})
                  </label>
                  <input
                    type="text"
                    value={fWelcomeHeading}
                    onChange={(e) => setFWelcomeHeading(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Default Subtitle</label>
                  <input
                    type="text"
                    value={fWelcomeSubtitle}
                    onChange={(e) => setFWelcomeSubtitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Default Welcome Message</label>
                <textarea
                  rows={2}
                  value={fWelcomeMessage}
                  onChange={(e) => setFWelcomeMessage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Default Animation</label>
                  <select
                    value={fWelcomeAnim}
                    onChange={(e) => setFWelcomeAnim(e.target.value as WelcomeAnimationStyle)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {WELCOME_ANIMATION_OPTIONS.filter(
                      (o) => !platformPolicy || platformPolicy.allowed_animation_styles.includes(o.value)
                    ).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Font Style</label>
                  <select
                    value={fFontPref}
                    onChange={(e) => setFFontPref(e.target.value as WelcomeFontPreference)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {WELCOME_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                    Duration ({Math.min(fWelcomeDur, platformPolicy?.max_duration_seconds ?? 6)}s)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={platformPolicy?.max_duration_seconds ?? 6}
                    step={0.2}
                    value={Math.min(fWelcomeDur, platformPolicy?.max_duration_seconds ?? 6)}
                    onChange={(e) => setFWelcomeDur(Number(e.target.value))}
                    className="w-full mt-2"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[10px] font-bold uppercase text-slate-500">
                  Permitted Animation Styles for Cafes
                </div>
                <div className="flex flex-wrap gap-2">
                  {WELCOME_ANIMATION_OPTIONS.map((opt) => {
                    const allowedByMaster = !platformPolicy || platformPolicy.allowed_animation_styles.includes(opt.value);
                    const checked = allowedByMaster && fAllowedAnims.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          allowedByMaster ? "border-slate-200 bg-white text-slate-700 cursor-pointer" : "border-slate-100 bg-slate-100 text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!allowedByMaster}
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...fAllowedAnims, opt.value]
                              : fAllowedAnims.filter((s) => s !== opt.value);
                            setFAllowedAnims(next.length > 0 ? next : ["minimal"]);
                          }}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="font-display text-base font-bold text-navy">Live Franchise & Cafe Preview</h3>
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3" style={{ backgroundColor: fPaper }}>
              <div className="flex items-center justify-between rounded-xl px-4 py-3 text-white shadow-sm" style={{ backgroundColor: fPrimary }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  {fLogoUrl && (
                    <img src={fLogoUrl} alt={franchise.name} className="h-8 w-8 rounded-lg object-cover border border-white/20" />
                  )}
                  <div className="min-w-0">
                    <div className="font-display text-base font-bold uppercase truncate">{franchise.name}</div>
                    <div className="text-[11px] opacity-80 truncate">{fTagline}</div>
                  </div>
                </div>
                <span
                  className="rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{ backgroundColor: fHighlight, color: getContrastTextColor(fHighlight) }}
                >
                  {franchise.franchise_code}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-between">
                <div className="text-xs">
                  <div className="font-bold" style={{ color: fPrimary }}>Sample Cafe Branch</div>
                  <div className="text-[11px] text-slate-400">Matches your Franchise Portal & Customer Menu</div>
                </div>
                <span className="rounded-lg px-3 py-1.5 text-xs font-bold text-white" style={{ backgroundColor: fAccent }}>
                  Manage Cafe
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {showWelcomePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md space-y-3 rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-navy">Franchise Welcome Screen Preview</h3>
              <button
                type="button"
                onClick={() => setShowWelcomePreview(false)}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600"
              >
                Close ✕
              </button>
            </div>
            <WelcomeScreen
              cafeName={franchise.name}
              tableNumber={1}
              welcome={{
                enabled: true,
                heading: fWelcomeHeading,
                subtitle: fWelcomeSubtitle,
                message: fWelcomeMessage,
                logoUrl: fLogoUrl || franchise.logo_url,
                primaryColor: fPrimary,
                secondaryColor: fSecondary,
                backgroundColor: fBgColor,
                accentColor: fAccent,
                highlightColor: fHighlight,
                fontPreference: fFontPref,
                animationStyle: fWelcomeAnim,
                durationSeconds: fWelcomeDur,
              }}
              previewMode={true}
              onComplete={() => setShowWelcomePreview(false)}
            />
          </div>
        </div>
      )}

      {editingCafe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveCafe} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">
              {editingCafe === "new" ? "Create Cafe" : "Edit Cafe"}
            </h3>
            <input
              type="text"
              required
              placeholder="Cafe Name"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Cafe Code (e.g. SUTO-01)"
                value={cCode}
                onChange={(e) => setCCode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono uppercase"
              />
              <input
                type="text"
                required
                placeholder="Public URL Slug (e.g. suto-main)"
                value={cPublicCode}
                onChange={(e) => setCPublicCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono lowercase"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Contact Phone"
                value={cContact}
                onChange={(e) => setCContact(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="WhatsApp (e.g. 919876543210)"
                value={cWhatsapp}
                onChange={(e) => setCWhatsapp(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <input
              type="text"
              placeholder="Opening Hours"
              value={cHours}
              onChange={(e) => setCHours(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Address"
              value={cAddress}
              onChange={(e) => setCAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Cafe Theme Colors (Portal, Menu & QR)
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">Primary</label>
                  <input type="color" value={cPrimary} onChange={(e) => setCPrimary(e.target.value)} className="h-8 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">Accent</label>
                  <input type="color" value={cAccent} onChange={(e) => setCAccent(e.target.value)} className="h-8 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">Highlight</label>
                  <input type="color" value={cHighlight} onChange={(e) => setCHighlight(e.target.value)} className="h-8 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Permitted Features (Bounded by {franchise.model_name})
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CONFIGURABLE_CAFE_MODULES.map((m) => {
                  const allowedByModel = Boolean(franchise.features[m.key]);
                  return (
                    <label
                      key={m.key}
                      className={`flex items-center gap-2 text-xs ${
                        allowedByModel ? "text-slate-700" : "text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!allowedByModel}
                        checked={allowedByModel && Boolean(cFeatures[m.key])}
                        onChange={(e) =>
                          setCFeatures((prev) => ({ ...prev, [m.key]: e.target.checked }))
                        }
                      />
                      <span>{m.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCafe(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                {busy ? "Saving..." : "Save Cafe"}
              </button>
            </div>
          </form>
        </div>
      )}

      {adminTargetCafe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAssignCafeAdmin} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">
              Assign Cafe Admin — {adminTargetCafe.name}
            </h3>
            <input
              type="text"
              required
              placeholder="Admin Full Name"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Admin Email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Initial Password (min 8 chars)"
              value={adminPass}
              onChange={(e) => setAdminPass(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAdminTargetCafe(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                {busy ? "Provisioning..." : "Assign Cafe Admin"}
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmArchiveCafe)}
        title="Archive Cafe"
        message={`Archive cafe "${confirmArchiveCafe?.name || ""}"? Historical orders remain preserved.`}
        confirmLabel="Archive Cafe"
        destructive={true}
        loading={busy}
        onConfirm={async () => {
          if (!confirmArchiveCafe) return;
          setBusy(true);
          const res = await updateCafeStatus(confirmArchiveCafe.id, franchise.franchise_id, "ARCHIVED");
          setBusy(false);
          const archivedName = confirmArchiveCafe.name;
          setConfirmArchiveCafe(null);
          if (!res.success) {
            setFeedback({ type: "error", message: res.error || "Could not archive cafe." });
            toast.error(res.error || "Could not archive cafe.");
            return;
          }
          toast.success(`Cafe "${archivedName}" archived.`);
          await loadAll();
        }}
        onCancel={() => setConfirmArchiveCafe(null)}
      />

      {adminResetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const res = await invokeUserProvisioning({
                action: "reset_user_password",
                franchiseId: franchise.franchise_id,
                cafeId: adminResetTarget.cafeId,
                targetUserId: adminResetTarget.userId,
                password: adminResetPassword,
              });
              setBusy(false);
              if (!res.success) {
                setFeedback({ type: "error", message: res.error || "Could not reset Cafe Admin password." });
                toast.error(res.error || "Could not reset Cafe Admin password.");
                return;
              }
              const email = adminResetTarget.email;
              setAdminResetTarget(null);
              setAdminResetPassword("");
              setFeedback({ type: "success", message: `Password updated for ${email}.` });
              toast.success(`Password updated for ${email}.`);
            }}
            className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-navy">Reset Cafe Admin Password</h3>
            <p className="text-xs text-slate-500">
              Set a new temporary password for <strong>{adminResetTarget.email}</strong>.
            </p>
            <input
              type="password"
              required
              minLength={8}
              placeholder="New Password (min 8 chars)"
              value={adminResetPassword}
              onChange={(e) => setAdminResetPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAdminResetTarget(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                {busy ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(adminSuspendTarget)}
        title={adminSuspendTarget?.nextActive ? "Reactivate Cafe Admin" : "Suspend Cafe Admin"}
        message={
          adminSuspendTarget?.nextActive
            ? `Reactivate account access for ${adminSuspendTarget?.email}?`
            : `Suspend account access for ${adminSuspendTarget?.email}? They will be blocked from signing in.`
        }
        confirmLabel={adminSuspendTarget?.nextActive ? "Activate" : "Suspend"}
        destructive={!adminSuspendTarget?.nextActive}
        loading={busy}
        onConfirm={async () => {
          if (!adminSuspendTarget) return;
          setBusy(true);
          const res = await invokeUserProvisioning({
            action: "set_user_active",
            franchiseId: franchise.franchise_id,
            cafeId: adminSuspendTarget.cafeId,
            targetUserId: adminSuspendTarget.userId,
            isActive: adminSuspendTarget.nextActive,
            suspendedReason: adminSuspendTarget.nextActive ? undefined : "Suspended by Franchise Admin",
          });
          setBusy(false);
          const targetEmail = adminSuspendTarget.email;
          const nextActive = adminSuspendTarget.nextActive;
          setAdminSuspendTarget(null);
          if (!res.success) {
            setFeedback({ type: "error", message: res.error || "Could not update Cafe Admin status." });
            toast.error(res.error || "Could not update Cafe Admin status.");
            return;
          }
          toast.success(nextActive ? `Reactivated ${targetEmail}.` : `Suspended ${targetEmail}.`);
          await loadAll();
        }}
        onCancel={() => setAdminSuspendTarget(null)}
      />
    </PortalLayout>
  );
}
