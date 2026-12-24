import { useState, useEffect, useCallback, useMemo } from "react";
import { PortalLayout, type NavItem } from "../../components/layout/PortalLayout";
import {
  fetchMasterAnalytics,
  fetchAllFranchises,
  fetchFranchiseModels,
  fetchFeatureModules,
  saveFranchise,
  updateFranchiseStatus,
  saveFranchiseModel,
  deleteUnusedFranchiseModel,
  toggleGlobalFeatureModule,
  fetchPlatformActivityLogs,
  fetchPlatformWelcomeSettings,
  savePlatformWelcomeSettings,
} from "../../services/masterService";
import { invokeUserProvisioning, logoutAdmin } from "../../services/authService";
import { THEME_PRESETS, normalizeHexColor } from "../../utils/themeUtils";
import { WELCOME_ANIMATION_OPTIONS } from "../../utils/welcomeUtils";
import { ConfirmModal } from "../../components/ui/ConfirmModal";
import { SpotlightCard } from "../../components/ui/SpotlightCard";
import { useToast } from "../../components/ui/ToastProvider";
import type {
  ActivityLogRecord,
  AuthContextResponse,
  EntityStatus,
  FeatureModule,
  FranchiseModel,
  FranchiseRecord,
  MasterAnalyticsResponse,
  PlatformWelcomeSettings,
  WelcomeAnimationStyle,
} from "../../types/saas";

interface Props {
  authContext: AuthContextResponse;
  onLoggedOut: () => void;
}

type MasterTab = "overview" | "franchises" | "models" | "welcome" | "logs";

export function MasterDashboardPage({ authContext, onLoggedOut }: Props) {
  const [activeTab, setActiveTab] = useState<MasterTab>("overview");
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<MasterAnalyticsResponse | null>(null);
  const [franchises, setFranchises] = useState<FranchiseRecord[]>([]);
  const [models, setModels] = useState<FranchiseModel[]>([]);
  const [modules, setModules] = useState<FeatureModule[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [welcomePolicy, setWelcomePolicy] = useState<PlatformWelcomeSettings | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Franchise Search & Filter
  const [franchiseSearch, setFranchiseSearch] = useState("");
  const [franchiseStatusFilter, setFranchiseStatusFilter] = useState<"ALL" | EntityStatus>("ALL");

  // Franchise Modal State
  const [editingFranchise, setEditingFranchise] = useState<FranchiseRecord | "new" | null>(null);
  const [fName, setFName] = useState("");
  const [fCode, setFCode] = useState("");
  const [fModelId, setFModelId] = useState("");
  const [fContactName, setFContactName] = useState("");
  const [fContactEmail, setFContactEmail] = useState("");
  const [fContactPhone, setFContactPhone] = useState("");
  const [fAddress, setFAddress] = useState("");
  const [fLogoUrl, setFLogoUrl] = useState("");
  const [fPrimary, setFPrimary] = useState("#132043");
  const [fAccent, setFAccent] = useState("#2f5fde");
  const [fHighlight, setFHighlight] = useState("#f4b400");
  const [fOverrides, setFOverrides] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [confirmArchiveFranchise, setConfirmArchiveFranchise] = useState<FranchiseRecord | null>(null);
  const toast = useToast();

  // Assign Franchise Admin Modal
  const [adminTargetFranchise, setAdminTargetFranchise] = useState<FranchiseRecord | null>(null);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminPass, setAdminPass] = useState("");

  // Reset Password Modal
  const [resetTargetUser, setResetTargetUser] = useState<{ userId: string; email: string; franchiseId: string } | null>(null);
  const [newResetPass, setNewResetPass] = useState("");

  // Franchise Model Modal
  const [editingModel, setEditingModel] = useState<FranchiseModel | "new" | null>(null);
  const [mCode, setMCode] = useState("");
  const [mName, setMName] = useState("");
  const [mDesc, setMDesc] = useState("");
  const [mMaxCafes, setMMaxCafes] = useState(1);
  const [mMaxTables, setMMaxTables] = useState(10);
  const [mFeatures, setMFeatures] = useState<Record<string, boolean>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ana, franList, modList, featList, actLogs, wPolicy] = await Promise.all([
        fetchMasterAnalytics(),
        fetchAllFranchises(),
        fetchFranchiseModels(),
        fetchFeatureModules(),
        fetchPlatformActivityLogs(60),
        fetchPlatformWelcomeSettings(),
      ]);
      setAnalytics(ana);
      setFranchises(franList);
      setModels(modList);
      setModules(featList);
      setLogs(actLogs);
      setWelcomePolicy(wPolicy);
    } catch (err) {
      setFeedback({ type: "error", message: err instanceof Error ? err.message : "Failed to load platform data." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredFranchises = useMemo(() => {
    return franchises.filter((f) => {
      if (franchiseStatusFilter !== "ALL" && f.status !== franchiseStatusFilter) return false;
      if (franchiseSearch.trim()) {
        const q = franchiseSearch.trim().toLowerCase();
        if (
          !f.name.toLowerCase().includes(q) &&
          !f.franchise_code.toLowerCase().includes(q) &&
          !(f.contact_email || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [franchises, franchiseSearch, franchiseStatusFilter]);

  const openFranchiseForm = (f: FranchiseRecord | "new") => {
    setEditingFranchise(f);
    if (f === "new") {
      setFName("");
      setFCode("");
      setFModelId(models[0]?.id || "");
      setFContactName("");
      setFContactEmail("");
      setFContactPhone("");
      setFAddress("");
      setFLogoUrl("");
      setFPrimary("#132043");
      setFAccent("#2f5fde");
      setFHighlight("#f4b400");
      setFOverrides({});
    } else {
      setFName(f.name);
      setFCode(f.franchise_code);
      setFModelId(f.model_id);
      setFContactName(f.contact_name || "");
      setFContactEmail(f.contact_email || "");
      setFContactPhone(f.contact_phone || "");
      setFAddress(f.address || "");
      setFLogoUrl(f.logo_url || "");
      setFPrimary(normalizeHexColor(f.branding_config?.primary_color, "#132043"));
      setFAccent(normalizeHexColor(f.branding_config?.accent_color, "#2f5fde"));
      setFHighlight(normalizeHexColor(f.branding_config?.highlight_color, "#f4b400"));
      setFOverrides(f.feature_overrides || {});
    }
  };

  const handleSaveFranchise = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await saveFranchise({
      id: editingFranchise !== "new" && editingFranchise ? editingFranchise.id : undefined,
      name: fName,
      franchise_code: fCode,
      model_id: fModelId,
      contact_name: fContactName,
      contact_email: fContactEmail,
      contact_phone: fContactPhone,
      address: fAddress,
      logo_url: fLogoUrl,
      feature_overrides: fOverrides,
      branding_config: {
        ...(editingFranchise !== "new" && editingFranchise?.branding_config
          ? editingFranchise.branding_config
          : {}),
        primary_color: fPrimary,
        accent_color: fAccent,
        highlight_color: fHighlight,
      },
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not save franchise." });
      return;
    }
    setEditingFranchise(null);
    setFeedback({ type: "success", message: "Franchise saved successfully." });
    await loadAll();
  };

  const handleAssignAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTargetFranchise) return;
    setBusy(true);
    setFeedback(null);
    const res = await invokeUserProvisioning({
      action: "create_franchise_admin",
      franchiseId: adminTargetFranchise.id,
      email: adminEmail,
      password: adminPass,
      fullName: adminName,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to assign Franchise Admin." });
      return;
    }
    setAdminTargetFranchise(null);
    setAdminEmail("");
    setAdminName("");
    setAdminPass("");
    setFeedback({ type: "success", message: `Franchise Admin provisioned for ${res.email}.` });
    await loadAll();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetUser) return;
    setBusy(true);
    const res = await invokeUserProvisioning({
      action: "reset_user_password",
      targetUserId: resetTargetUser.userId,
      franchiseId: resetTargetUser.franchiseId,
      password: newResetPass,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Password reset failed." });
      return;
    }
    setResetTargetUser(null);
    setNewResetPass("");
    setFeedback({ type: "success", message: `Password updated for ${resetTargetUser.email}.` });
  };

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await saveFranchiseModel({
      id: editingModel !== "new" && editingModel ? editingModel.id : undefined,
      code: mCode,
      name: mName,
      description: mDesc,
      max_cafes: mMaxCafes,
      max_tables_per_cafe: mMaxTables,
      enabledModules: mFeatures,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to save franchise model." });
      return;
    }
    setEditingModel(null);
    setFeedback({ type: "success", message: "Franchise model & feature permissions saved." });
    await loadAll();
  };

  const navItems: NavItem[] = [
    { id: "overview", label: "Platform Overview", icon: "📊" },
    { id: "franchises", label: "Franchises", icon: "🏢", badge: franchises.filter((f) => f.status !== "ARCHIVED").length },
    { id: "models", label: "Models & Features", icon: "🎛️" },
    { id: "welcome", label: "Welcome Screen Rules", icon: "✨" },
    { id: "logs", label: "Activity & Audit Logs", icon: "📜" },
  ];

  return (
    <PortalLayout
      title="Suto SaaS Control"
      subtitle="Master Platform Authority"
      roleLabel="Level 1 • Master Admin"
      userEmail={authContext.user?.email || ""}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as MasterTab)}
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
          Loading Master Admin Console...
        </div>
      ) : activeTab === "overview" && analytics ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Franchises</div>
              <div className="kpi-value mt-1 text-2xl font-black text-navy">{analytics.summary.totalFranchises}</div>
              <div className="text-[11px] text-slate-500">
                {analytics.summary.activeFranchises} active • {analytics.summary.suspendedFranchises} suspended
              </div>
            </SpotlightCard>
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Total Cafes</div>
              <div className="kpi-value mt-1 text-2xl font-black text-blueink">{analytics.summary.totalCafes}</div>
              <div className="text-[11px] text-slate-500">{analytics.summary.activeCafes} active cafes</div>
            </SpotlightCard>
            <SpotlightCard className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-slate-400">Platform Admins</div>
              <div className="kpi-value mt-1 text-2xl font-black text-indigo-600">{analytics.summary.totalAdmins}</div>
              <div className="text-[11px] text-slate-500">Franchise & Cafe Owners</div>
            </SpotlightCard>
            <SpotlightCard
              spotlightColor="rgba(16, 185, 129, 0.14)"
              className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm"
            >
              <div className="text-[11px] font-bold uppercase text-emerald-800">Overall Sales</div>
              <div className="kpi-value mt-1 text-2xl font-black text-emerald-700">
                ₹{Number(analytics.summary.overallSales).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-emerald-700">{analytics.summary.totalOrders} total orders</div>
            </SpotlightCard>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-navy">
                Franchise-Wise Performance (Aggregated Non-PII)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Franchise</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Cafes</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">Net Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.franchises.map((f) => (
                    <tr key={f.franchiseId} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold text-navy">{f.name}</td>
                      <td className="px-4 py-3 font-mono text-slate-500">{f.franchiseCode}</td>
                      <td className="px-4 py-3">{f.modelName}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            f.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {f.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{f.cafeCount}</td>
                      <td className="px-4 py-3 text-right font-semibold">{f.orderCount}</td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">
                        ₹{Number(f.totalSales).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === "franchises" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                placeholder="Search franchises..."
                value={franchiseSearch}
                onChange={(e) => setFranchiseSearch(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs w-56"
              />
              <select
                value={franchiseStatusFilter}
                onChange={(e) => setFranchiseStatusFilter(e.target.value as any)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <button
              onClick={() => openFranchiseForm("new")}
              className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              + Create Franchise
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredFranchises.map((f) => (
              <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-bold text-navy">{f.name}</h3>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {f.franchise_code}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Model: <strong>{f.franchise_models?.name}</strong> • Cafes:{" "}
                      <strong>
                        {f.cafe_count ?? 0} / {f.franchise_models?.max_cafes}
                      </strong>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      f.status === "ACTIVE"
                        ? "bg-emerald-100 text-emerald-800"
                        : f.status === "SUSPENDED"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {f.status}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                  <div className="font-bold text-slate-600">Assigned Franchise Admin(s):</div>
                  {f.admin_emails && f.admin_emails.length > 0 ? (
                    f.admin_emails.map((adm) => (
                      <div key={adm.user_id} className="flex items-center justify-between gap-2">
                        <span>
                          {adm.full_name} ({adm.email})
                        </span>
                        <button
                          onClick={() => {
                            setResetTargetUser({ userId: adm.user_id, email: adm.email, franchiseId: f.id });
                            setNewResetPass("");
                          }}
                          className="text-[11px] font-bold text-blueink hover:underline"
                        >
                          Reset Password
                        </button>
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-400">No administrator assigned yet.</span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={() => openFranchiseForm(f)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50"
                  >
                    Edit Details
                  </button>
                  <button
                    onClick={() => setAdminTargetFranchise(f)}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blueink hover:bg-blue-100"
                  >
                    + Assign Admin
                  </button>
                  {f.status === "ACTIVE" ? (
                    <button
                      onClick={async () => {
                        const res = await updateFranchiseStatus(f.id, "SUSPENDED");
                        if (!res.success) {
                          setFeedback({ type: "error", message: res.error || "Could not suspend franchise." });
                          return;
                        }
                        await loadAll();
                      }}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800"
                    >
                      Suspend
                    </button>
                  ) : f.status !== "ARCHIVED" ? (
                    <button
                      onClick={async () => {
                        const res = await updateFranchiseStatus(f.id, "ACTIVE");
                        if (!res.success) {
                          setFeedback({ type: "error", message: res.error || "Could not activate franchise." });
                          return;
                        }
                        await loadAll();
                      }}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700"
                    >
                      Activate
                    </button>
                  ) : null}
                  {f.status !== "ARCHIVED" && (
                    <button
                      onClick={() => setConfirmArchiveFranchise(f)}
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
      ) : activeTab === "models" ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h2 className="font-display text-base font-bold text-navy">Configurable Franchise Models</h2>
              <p className="text-xs text-slate-500">
                Create or customize models, cafe/table quotas, and backend-enforced feature modules.
              </p>
            </div>
            <button
              onClick={() => {
                setEditingModel("new");
                setMCode("");
                setMName("");
                setMDesc("");
                setMMaxCafes(5);
                setMMaxTables(25);
                const initFlags: Record<string, boolean> = {};
                modules.forEach((m) => (initFlags[m.module_key] = m.category === "core"));
                setMFeatures(initFlags);
              }}
              className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white"
            >
              + Create Custom Model
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {models.map((m) => (
              <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display text-base font-bold text-navy">{m.name}</h3>
                    <div className="text-xs text-slate-500">
                      Max Cafes: <strong>{m.max_cafes}</strong> • Max Tables/Cafe: <strong>{m.max_tables_per_cafe}</strong>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => {
                        setEditingModel(m);
                        setMCode(m.code);
                        setMName(m.name);
                        setMDesc(m.description || "");
                        setMMaxCafes(m.max_cafes);
                        setMMaxTables(m.max_tables_per_cafe);
                        const map: Record<string, boolean> = {};
                        (m.plan_features || []).forEach((pf) => (map[pf.module_key] = pf.is_enabled));
                        setMFeatures(map);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                    >
                      Configure
                    </button>
                    {!m.is_system && (
                      <button
                        onClick={async () => {
                          const res = await deleteUnusedFranchiseModel(m.id);
                          if (!res.success) setFeedback({ type: "error", message: res.error || "Cannot delete model" });
                          else await loadAll();
                        }}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-500">{m.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(m.plan_features || [])
                    .filter((pf) => pf.is_enabled)
                    .map((pf) => (
                      <span
                        key={pf.module_key}
                        className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                      >
                        {pf.module_key}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-display text-base font-bold text-navy mb-3">Platform-Wide Feature Flags</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((mod) => (
                <label
                  key={mod.module_key}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-navy">{mod.name}</div>
                    <div className="text-[11px] text-slate-400">{mod.module_key}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={mod.is_globally_enabled}
                    onChange={async () => {
                      const res = await toggleGlobalFeatureModule(mod.module_key, !mod.is_globally_enabled);
                      if (!res.success) {
                        setFeedback({ type: "error", message: res.error || "Could not update feature flag." });
                        return;
                      }
                      await loadAll();
                    }}
                    className="h-4 w-4"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      ) : activeTab === "welcome" && welcomePolicy ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-navy">
              Platform-Wide Welcome Screen Governance & Defaults
            </h2>
            <p className="text-xs text-slate-500">
              Control global availability, permitted animation styles, maximum animation duration, and fallback defaults inherited by Franchises and Cafes.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-bold text-navy cursor-pointer">
              <span>Enable Welcome Screen Globally</span>
              <input
                type="checkbox"
                checked={welcomePolicy.welcome_enabled}
                onChange={(e) => setWelcomePolicy({ ...welcomePolicy, welcome_enabled: e.target.checked })}
                className="h-4 w-4"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-bold text-navy cursor-pointer">
              <span>Allow Individual Cafe Customization</span>
              <input
                type="checkbox"
                checked={welcomePolicy.allow_cafe_customization}
                onChange={(e) =>
                  setWelcomePolicy({ ...welcomePolicy, allow_cafe_customization: e.target.checked })
                }
                className="h-4 w-4"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                Maximum Duration Cap ({welcomePolicy.max_duration_seconds}s)
              </label>
              <input
                type="range"
                min={1.5}
                max={8}
                step={0.5}
                value={welcomePolicy.max_duration_seconds}
                onChange={(e) =>
                  setWelcomePolicy({ ...welcomePolicy, max_duration_seconds: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                Global Default Duration ({welcomePolicy.default_duration_seconds}s)
              </label>
              <input
                type="range"
                min={1}
                max={welcomePolicy.max_duration_seconds}
                step={0.2}
                value={Math.min(welcomePolicy.default_duration_seconds, welcomePolicy.max_duration_seconds)}
                onChange={(e) =>
                  setWelcomePolicy({ ...welcomePolicy, default_duration_seconds: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-bold uppercase text-slate-500">Permitted Animation Styles</div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {WELCOME_ANIMATION_OPTIONS.map((opt) => {
                const checked = welcomePolicy.allowed_animation_styles.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...welcomePolicy.allowed_animation_styles, opt.value]
                          : welcomePolicy.allowed_animation_styles.filter((s) => s !== opt.value);
                        setWelcomePolicy({
                          ...welcomePolicy,
                          allowed_animation_styles: next.length > 0 ? next : ["minimal"],
                        });
                      }}
                      className="mt-0.5 h-4 w-4"
                    />
                    <div>
                      <div className="font-bold text-navy">{opt.label}</div>
                      <div className="text-[11px] text-slate-400">{opt.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                Default Heading (supports {"{cafe_name}"})
              </label>
              <input
                type="text"
                value={welcomePolicy.default_heading}
                onChange={(e) => setWelcomePolicy({ ...welcomePolicy, default_heading: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Default Animation Style</label>
              <select
                value={welcomePolicy.default_animation_style}
                onChange={(e) =>
                  setWelcomePolicy({
                    ...welcomePolicy,
                    default_animation_style: e.target.value as WelcomeAnimationStyle,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {WELCOME_ANIMATION_OPTIONS.filter((o) =>
                  welcomePolicy.allowed_animation_styles.includes(o.value)
                ).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Default Subtitle</label>
              <input
                type="text"
                value={welcomePolicy.default_subtitle}
                onChange={(e) => setWelcomePolicy({ ...welcomePolicy, default_subtitle: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Default Message</label>
              <input
                type="text"
                value={welcomePolicy.default_message}
                onChange={(e) => setWelcomePolicy({ ...welcomePolicy, default_message: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const res = await savePlatformWelcomeSettings(welcomePolicy);
                setBusy(false);
                if (!res.success) {
                  setFeedback({ type: "error", message: res.error || "Could not save welcome governance rules." });
                } else {
                  setFeedback({ type: "success", message: "Platform Welcome Screen governance rules saved." });
                }
              }}
              className="rounded-xl bg-blueink px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Global Welcome Rules"}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-navy mb-4">Platform Activity & Audit Logs</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {logs.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-mono font-bold text-blueink">{l.action}</span>{" "}
                  <span className="text-slate-600">on {l.entity_type}</span>
                  <div className="text-[11px] text-slate-400">
                    Actor: {l.actor_email || "System"} ({l.actor_role || "system"})
                  </div>
                </div>
                <span className="text-[11px] text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {editingFranchise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveFranchise} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">
              {editingFranchise === "new" ? "Create Franchise" : "Edit Franchise"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Franchise Name"
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Code (e.g. SUTO-GRP)"
                value={fCode}
                onChange={(e) => setFCode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Franchise Model *</label>
              <select
                value={fModelId}
                onChange={(e) => setFModelId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (up to {m.max_cafes} cafes, {m.max_tables_per_cafe} tables/cafe)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Contact Name"
                value={fContactName}
                onChange={(e) => setFContactName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder="Contact Email"
                value={fContactEmail}
                onChange={(e) => setFContactEmail(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Contact Phone"
                value={fContactPhone}
                onChange={(e) => setFContactPhone(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="url"
                placeholder="Logo URL (optional)"
                value={fLogoUrl}
                onChange={(e) => setFLogoUrl(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Address"
              value={fAddress}
              onChange={(e) => setFAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">Franchise Theme Colors</div>
              <div className="flex flex-wrap gap-1.5">
                {THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setFPrimary(preset.primaryColor);
                      setFAccent(preset.accentColor);
                      setFHighlight(preset.highlightColor);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold"
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: preset.primaryColor }} />
                    {preset.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">Primary</label>
                  <input type="color" value={fPrimary} onChange={(e) => setFPrimary(e.target.value)} className="h-8 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">Accent</label>
                  <input type="color" value={fAccent} onChange={(e) => setFAccent(e.target.value)} className="h-8 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500">Highlight</label>
                  <input type="color" value={fHighlight} onChange={(e) => setFHighlight(e.target.value)} className="h-8 w-full rounded border border-slate-200 cursor-pointer" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingFranchise(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                {busy ? "Saving..." : "Save Franchise"}
              </button>
            </div>
          </form>
        </div>
      )}

      {adminTargetFranchise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAssignAdmin} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">
              Assign Franchise Admin — {adminTargetFranchise.name}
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
              <button type="button" onClick={() => setAdminTargetFranchise(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                {busy ? "Provisioning..." : "Create & Assign Admin"}
              </button>
            </div>
          </form>
        </div>
      )}

      {resetTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleResetPassword} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">Reset Password ({resetTargetUser.email})</h3>
            <input
              type="password"
              required
              minLength={8}
              placeholder="New Password (min 8 chars)"
              value={newResetPass}
              onChange={(e) => setNewResetPass(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setResetTargetUser(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white">
                {busy ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveModel} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">
              {editingModel === "new" ? "Create Franchise Model" : `Configure ${editingModel.name}`}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Model Code (e.g. custom_gold)"
                value={mCode}
                onChange={(e) => setMCode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                required
                placeholder="Model Name"
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Description"
              value={mDesc}
              onChange={(e) => setMDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400">Max Cafes</label>
                <input
                  type="number"
                  min={1}
                  value={mMaxCafes}
                  onChange={(e) => setMMaxCafes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400">Max Tables / Cafe</label>
                <input
                  type="number"
                  min={1}
                  value={mMaxTables}
                  onChange={(e) => setMMaxTables(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              {modules.map((mod) => (
                <label key={mod.module_key} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs">
                  <input
                    type="checkbox"
                    checked={Boolean(mFeatures[mod.module_key])}
                    onChange={(e) =>
                      setMFeatures((prev) => ({ ...prev, [mod.module_key]: e.target.checked }))
                    }
                  />
                  <span>{mod.name}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingModel(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                {busy ? "Saving..." : "Save Model"}
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmArchiveFranchise)}
        title="Archive Franchise"
        message={`Archive franchise "${confirmArchiveFranchise?.name || ""}"? Associated records will remain preserved.`}
        confirmLabel="Archive Franchise"
        destructive={true}
        loading={busy}
        onConfirm={async () => {
          if (!confirmArchiveFranchise) return;
          setBusy(true);
          const res = await updateFranchiseStatus(confirmArchiveFranchise.id, "ARCHIVED");
          setBusy(false);
          const archivedName = confirmArchiveFranchise.name;
          setConfirmArchiveFranchise(null);
          if (!res.success) {
            setFeedback({ type: "error", message: res.error || "Could not archive franchise." });
            toast.error(res.error || "Could not archive franchise.");
            return;
          }
          toast.success(`Franchise "${archivedName}" archived.`);
          await loadAll();
        }}
        onCancel={() => setConfirmArchiveFranchise(null)}
      />
    </PortalLayout>
  );
}
