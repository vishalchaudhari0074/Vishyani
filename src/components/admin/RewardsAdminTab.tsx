import { useState, useEffect, useMemo, useCallback } from "react";
import type {
  RewardCampaign,
  RewardActivity,
  RewardVerificationRequest,
  CustomerRewardState,
  RewardStampHistory,
  RewardActivityType,
  RewardStatus,
} from "../../types";
import {
  fetchActiveRewardCampaign,
  saveRewardCampaign,
  fetchAllRewardRequests,
  approveRewardRequest,
  rejectRewardRequest,
  fetchAdminCustomerRewardDetail,
  redeemReward,
  fetchAllCustomerProfiles,
  saveCustomerRewardProfile,
  deleteCustomerRewardProfile,
  deleteRewardRequest,
  saveRewardActivity,
  deleteRewardActivity,
} from "../../services/rewardService";
import { ConfirmModal } from "../ui/ConfirmModal";
import {
  getTodayDateString,
  getYesterdayDateString,
  formatFriendlyDate,
} from "../../utils/dateUtils";
import { normalizeIndianPhone } from "../../utils/orderUtils";

interface Props {
  franchiseId: string;
  cafeId: string;
  cafeName: string;
  onRequestUpdated?: () => void;
}

function getLocalIsoDate(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function RewardsAdminTab({ franchiseId, cafeId, cafeName, onRequestUpdated }: Props) {
  const [campaign, setCampaign] = useState<RewardCampaign | null>(null);
  const [activities, setActivities] = useState<RewardActivity[]>([]);
  const [requests, setRequests] = useState<RewardVerificationRequest[]>([]);
  const [customerProfiles, setCustomerProfiles] = useState<CustomerRewardState[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [todayDateStr, setTodayDateStr] = useState<string>(getTodayDateString());
  const [rewardDateFilter, setRewardDateFilter] = useState<string>("today");
  const [subTab, setSubTab] = useState<"requests" | "config" | "customers">("requests");

  const [rejectionModalRequest, setRejectionModalRequest] = useState<RewardVerificationRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [campaignName, setCampaignName] = useState("");
  const [campaignDesc, setCampaignDesc] = useState("");
  const [requiredVisitsInput, setRequiredVisitsInput] = useState<number>(5);
  const [expiryDateInput, setExpiryDateInput] = useState("");
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const [editingActivity, setEditingActivity] = useState<RewardActivity | "new" | null>(null);
  const [actVisitNo, setActVisitNo] = useState<number>(1);
  const [actType, setActType] = useState<RewardActivityType>("VISIT_VERIFICATION");
  const [actTitle, setActTitle] = useState("");
  const [actDesc, setActDesc] = useState("");
  const [actUrl, setActUrl] = useState("");
  const [actIsActive, setActIsActive] = useState(true);

  const [customerSearchPhone, setCustomerSearchPhone] = useState("");
  const [searchedProfile, setSearchedProfile] = useState<CustomerRewardState | null>(null);
  const [searchedHistory, setSearchedHistory] = useState<RewardStampHistory[]>([]);
  const [customerLookupLoading, setCustomerLookupLoading] = useState(false);

  const [editingCustomerProfile, setEditingCustomerProfile] = useState<CustomerRewardState | "new" | null>(null);
  const [custEditPhone, setCustEditPhone] = useState("");
  const [custEditName, setCustEditName] = useState("");
  const [custEditStamps, setCustEditStamps] = useState<number>(0);
  const [custEditVisits, setCustEditVisits] = useState<number>(0);
  const [custEditCycle, setCustEditCycle] = useState<number>(1);
  const [custEditStatus, setCustEditStatus] = useState<RewardStatus>("ACTIVE");

  const loadData = useCallback(
    async (showLoader = false) => {
      if (showLoader) setLoading(true);
      try {
        const [{ campaign: camp, activities: acts }, reqs, profs] = await Promise.all([
          fetchActiveRewardCampaign(cafeId),
          fetchAllRewardRequests(cafeId),
          fetchAllCustomerProfiles(cafeId),
        ]);

        setCampaign(camp);
        setActivities(acts);
        setRequests(reqs);
        setCustomerProfiles(profs);

        if (camp) {
          setCampaignName(camp.name);
          setCampaignDesc(camp.description);
          setRequiredVisitsInput(camp.requiredVisits);
          setExpiryDateInput(camp.expiryDate ? camp.expiryDate.slice(0, 10) : "");
        }
      } catch (err) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to load rewards data.",
        });
      } finally {
        setLoading(false);
      }
    },
    [cafeId]
  );

  useEffect(() => {
    loadData(true);
  }, [loadData]);

  useEffect(() => {
    const midnightInterval = setInterval(() => {
      const realToday = getTodayDateString();
      if (realToday !== todayDateStr) {
        setTodayDateStr(realToday);
      }
    }, 5000);
    return () => clearInterval(midnightInterval);
  }, [todayDateStr]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (rewardDateFilter === "all") return true;
      const localDate = getLocalIsoDate(r.submittedAt);
      if (rewardDateFilter === "today") return localDate === todayDateStr;
      if (rewardDateFilter === "yesterday") return localDate === getYesterdayDateString();
      return localDate === rewardDateFilter;
    });
  }, [requests, rewardDateFilter, todayDateStr]);

  const pendingRequests = useMemo(
    () => filteredRequests.filter((r) => r.requestStatus === "PENDING"),
    [filteredRequests]
  );

  const handleApprove = async (req: RewardVerificationRequest) => {
    setIsProcessingAction(true);
    setFeedback(null);
    try {
      const res = await approveRewardRequest(req.id, cafeId);
      if (res.success) {
        setFeedback({ type: "success", message: `Approved Visit ${req.visitNumber} for +91 ${req.customerPhone}.` });
        await loadData();
        onRequestUpdated?.();
      } else {
        setFeedback({ type: "error", message: res.message || "Could not approve request." });
      }
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionModalRequest) return;
    setIsProcessingAction(true);
    setFeedback(null);
    try {
      const res = await rejectRewardRequest(
        rejectionModalRequest.id,
        rejectionReason.trim() || "Could not verify activity",
        cafeId
      );
      if (res.success) {
        setRejectionModalRequest(null);
        setRejectionReason("");
        setFeedback({ type: "success", message: "Reward verification request rejected." });
        await loadData();
        onRequestUpdated?.();
      } else {
        setFeedback({ type: "error", message: res.message || "Could not reject request." });
      }
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    setFeedback(null);
    try {
      const res = await saveRewardCampaign({
        franchiseId,
        cafeId,
        campaign: {
          id: campaign?.id,
          name: campaignName,
          description: campaignDesc,
          requiredVisits: requiredVisitsInput,
          expiryDate: expiryDateInput ? `${expiryDateInput}T23:59:59+05:30` : undefined,
        },
      });
      if (res.success) {
        setFeedback({ type: "success", message: "Reward campaign configuration saved." });
        await loadData();
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to save campaign." });
      }
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaign) {
      setFeedback({ type: "error", message: "Save the reward campaign first before adding visit steps." });
      return;
    }
    const res = await saveRewardActivity({
      franchiseId,
      cafeId,
      rewardId: campaign.id,
      activity: {
        id: editingActivity !== "new" && editingActivity ? editingActivity.id : undefined,
        visitNumber: actVisitNo,
        activityType: actType,
        title: actTitle,
        description: actDesc,
        externalUrl: actUrl || undefined,
        isActive: actIsActive,
      },
    });
    if (res.success) {
      setEditingActivity(null);
      setFeedback({ type: "success", message: `Visit ${actVisitNo} activity saved.` });
      await loadData();
    } else {
      setFeedback({ type: "error", message: res.error || "Failed to save activity." });
    }
  };

  const handleCustomerLookup = async (phoneOverride?: string) => {
    const clean = normalizeIndianPhone(phoneOverride ?? customerSearchPhone);
    if (!clean) {
      setFeedback({ type: "error", message: "Enter a valid 10-digit Indian mobile number." });
      return;
    }
    setCustomerLookupLoading(true);
    setFeedback(null);
    try {
      const detail = await fetchAdminCustomerRewardDetail(cafeId, clean);
      setSearchedProfile(detail.profile);
      setSearchedHistory(detail.history);
      if (!detail.profile) {
        setFeedback({ type: "error", message: `No reward profile found for +91 ${clean} at ${cafeName}.` });
      }
    } finally {
      setCustomerLookupLoading(false);
    }
  };

  const handleRedeem = () => {
    if (!searchedProfile?.id) return;
    const profileId = searchedProfile.id;
    const phone = searchedProfile.customerPhone;
    setConfirmDialog({
      title: "Redeem Reward",
      message: `Mark reward REDEEMED for +91 ${phone} and start the next loyalty cycle?`,
      confirmLabel: "Mark Redeemed",
      destructive: false,
      onConfirm: async () => {
        setIsProcessingAction(true);
        try {
          const res = await redeemReward(profileId, cafeId, phone);
          if (res.success) {
            setFeedback({
              type: "success",
              message: `Reward redeemed! Customer moved to Cycle ${res.nextCycle}.`,
            });
            await loadData();
            await handleCustomerLookup(phone);
          } else {
            setFeedback({ type: "error", message: res.message || "Redemption failed." });
          }
        } finally {
          setIsProcessingAction(false);
        }
      },
    });
  };

  const handleSaveCustomerModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaign) {
      setFeedback({ type: "error", message: "Create an active reward campaign first." });
      return;
    }
    const res = await saveCustomerRewardProfile({
      franchiseId,
      cafeId,
      rewardId: campaign.id,
      profile: {
        id: editingCustomerProfile !== "new" && editingCustomerProfile ? editingCustomerProfile.id : undefined,
        customerPhone: custEditPhone,
        customerName: custEditName,
        currentStampCount: custEditStamps,
        currentVisitCount: custEditVisits,
        cycleNumber: custEditCycle,
        status: custEditStatus,
      },
    });
    if (res.success) {
      setEditingCustomerProfile(null);
      setFeedback({ type: "success", message: "Customer reward profile saved." });
      await loadData();
    } else {
      setFeedback({ type: "error", message: res.error || "Could not save profile." });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-display text-lg font-bold text-navy">{cafeName} — Loyalty Rewards Console</h2>
          <p className="text-xs text-slate-500">
            Verify customer claims, configure dynamic visit tasks, and redeem unlocked rewards.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
          {(["requests", "config", "customers"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setSubTab(t)}
              className={`rounded-lg px-3 py-1.5 transition-all ${
                subTab === t ? "bg-navy text-white shadow-sm" : "text-slate-600 hover:text-navy"
              }`}
            >
              {t === "requests"
                ? `Requests (${pendingRequests.length} pending)`
                : t === "config"
                ? "Campaign & Steps"
                : `Customers (${customerProfiles.length})`}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="font-bold">✕</button>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs font-semibold text-slate-400">Loading rewards console...</div>
      ) : subTab === "requests" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {[
                { key: "today", label: `Today (${formatFriendlyDate(todayDateStr)})` },
                { key: "yesterday", label: "Yesterday" },
                { key: "all", label: "All Dates" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setRewardDateFilter(opt.key)}
                  className={`rounded-lg px-3 py-1.5 ${
                    rewardDateFilter === opt.key ? "bg-blueink text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <input
                type="date"
                aria-label="Filter rewards by date"
                value={rewardDateFilter.match(/^\d{4}-\d{2}-\d{2}$/) ? rewardDateFilter : ""}
                onChange={(e) => setRewardDateFilter(e.target.value || "today")}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
              />
            </div>

            <button
              onClick={() => loadData(true)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              🔄 Refresh
            </button>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
              No verification requests match this date filter.
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-navy">{req.customerName}</span>
                      <span className="font-mono text-xs text-slate-500">+91 {req.customerPhone}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          req.requestStatus === "PENDING"
                            ? "bg-amber-100 text-amber-800"
                            : req.requestStatus === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {req.requestStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Cycle {req.cycleNumber} • Visit {req.visitNumber} •{" "}
                      <strong>{req.activityType.replace(/_/g, " ")}</strong>
                      {req.orderId && ` • Order #${req.orderId}`}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Submitted: {new Date(req.submittedAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {req.requestStatus === "PENDING" && (
                      <>
                        <button
                          disabled={isProcessingAction}
                          onClick={() => handleApprove(req)}
                          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          ✓ Approve Stamp
                        </button>
                        <button
                          disabled={isProcessingAction}
                          onClick={() => {
                            setRejectionModalRequest(req);
                            setRejectionReason("");
                          }}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          ✕ Reject
                        </button>
                      </>
                    )}
                    <button
                      onClick={() =>
                        setConfirmDialog({
                          title: "Delete Verification Request",
                          message: "Delete this verification request record?",
                          confirmLabel: "Delete",
                          destructive: true,
                          onConfirm: async () => {
                            await deleteRewardRequest(req.id, cafeId);
                            await loadData();
                          },
                        })
                      }
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : subTab === "config" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveCampaign} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="font-display text-base font-bold text-navy">Reward Campaign Settings</h3>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Reward Title *</label>
              <input
                type="text"
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g. Free Thick Cold Coffee"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Description</label>
              <textarea
                rows={2}
                value={campaignDesc}
                onChange={(e) => setCampaignDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Required Visits *</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={requiredVisitsInput}
                  onChange={(e) => setRequiredVisitsInput(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Expiry Date</label>
                <input
                  type="date"
                  value={expiryDateInput}
                  onChange={(e) => setExpiryDateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={isSavingConfig}
              className="w-full rounded-xl bg-blueink py-3 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
            >
              {isSavingConfig ? "Saving..." : "Save Campaign"}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy">Visit Activity Steps</h3>
              <button
                type="button"
                onClick={() => {
                  setEditingActivity("new");
                  setActVisitNo(activities.length + 1);
                  setActType("VISIT_VERIFICATION");
                  setActTitle("");
                  setActDesc("");
                  setActUrl("");
                  setActIsActive(true);
                }}
                className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white"
              >
                + Add Step
              </button>
            </div>

            {activities.length === 0 ? (
              <p className="text-xs text-slate-400">No visit steps configured yet.</p>
            ) : (
              <div className="space-y-2.5">
                {activities.map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div>
                      <div className="font-bold text-navy">
                        Visit {a.visitNumber}: {a.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.activityType} {a.externalUrl ? `• ${a.externalUrl}` : ""}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          setEditingActivity(a);
                          setActVisitNo(a.visitNumber);
                          setActType(a.activityType);
                          setActTitle(a.title);
                          setActDesc(a.description);
                          setActUrl(a.externalUrl || "");
                          setActIsActive(a.isActive);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() =>
                          setConfirmDialog({
                            title: "Delete Activity Step",
                            message: "Delete this loyalty activity step?",
                            confirmLabel: "Delete",
                            destructive: true,
                            onConfirm: async () => {
                              await deleteRewardActivity(a.id, cafeId);
                              await loadData();
                            },
                          })
                        }
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-display text-base font-bold text-navy">Customer Lookup & Reward Redemption</h3>
              <button
                onClick={() => {
                  setEditingCustomerProfile("new");
                  setCustEditPhone("");
                  setCustEditName("");
                  setCustEditStamps(0);
                  setCustEditVisits(0);
                  setCustEditCycle(1);
                  setCustEditStatus("ACTIVE");
                }}
                className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white"
              >
                + Add Customer Profile
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="tel"
                placeholder="Enter 10-digit mobile number"
                value={customerSearchPhone}
                onChange={(e) => setCustomerSearchPhone(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono"
              />
              <button
                onClick={() => handleCustomerLookup()}
                disabled={customerLookupLoading}
                className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white"
              >
                {customerLookupLoading ? "Searching..." : "Lookup"}
              </button>
            </div>

            {searchedProfile && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-navy">
                      {searchedProfile.customerName || "Customer"} (+91 {searchedProfile.customerPhone})
                    </div>
                    <div className="text-xs text-slate-600">
                      Cycle {searchedProfile.cycleNumber} • Stamps: {searchedProfile.currentStampCount} • Status:{" "}
                      <strong>{searchedProfile.status}</strong>
                    </div>
                  </div>
                  {searchedProfile.status === "UNLOCKED" && (
                    <button
                      onClick={handleRedeem}
                      disabled={isProcessingAction}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      🎉 Mark Redeemed & Advance Cycle
                    </button>
                  )}
                </div>

                {searchedHistory.length > 0 && (
                  <div className="border-t border-slate-200 pt-2 text-xs space-y-1">
                    {searchedHistory.map((h) => (
                      <div key={h.id} className="flex justify-between text-slate-600">
                        <span>Cycle {h.cycleNumber} • {h.action} (Visit {h.visitNumber})</span>
                        <span>{new Date(h.createdAt).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-display text-sm font-bold text-navy uppercase tracking-wider mb-3">
              All Enrolled Customers ({customerProfiles.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {customerProfiles.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <span className="font-bold text-navy">{p.customerName || "Customer"}</span>{" "}
                    <span className="font-mono text-slate-500">+91 {p.customerPhone}</span>
                    <div className="text-[11px] text-slate-500">
                      Cycle {p.cycleNumber} • Stamps: {p.currentStampCount} • {p.status}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setCustomerSearchPhone(p.customerPhone);
                        handleCustomerLookup(p.customerPhone);
                      }}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blueink"
                    >
                      Inspect
                    </button>
                    <button
                      onClick={() => {
                        setEditingCustomerProfile(p);
                        setCustEditPhone(p.customerPhone);
                        setCustEditName(p.customerName || "");
                        setCustEditStamps(p.currentStampCount);
                        setCustEditVisits(p.currentVisitCount);
                        setCustEditCycle(p.cycleNumber);
                        setCustEditStatus(p.status);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        if (!p.id) return;
                        const pid = p.id;
                        setConfirmDialog({
                          title: "Delete Loyalty Profile",
                          message: `Delete loyalty profile for +91 ${p.customerPhone}?`,
                          confirmLabel: "Delete",
                          destructive: true,
                          onConfirm: async () => {
                            await deleteCustomerRewardProfile(pid, cafeId);
                            await loadData();
                          },
                        });
                      }}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {rejectionModalRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleRejectSubmit} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-navy">Reject Verification Claim</h3>
            <textarea
              rows={3}
              required
              placeholder="Reason for rejection..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectionModalRequest(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={isProcessingAction} className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white">
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {editingActivity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveActivity} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-navy">
              {editingActivity === "new" ? "Add Visit Activity" : "Edit Visit Activity"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                value={actVisitNo}
                onChange={(e) => setActVisitNo(Number(e.target.value))}
                placeholder="Visit #"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={actType}
                onChange={(e) => setActType(e.target.value as RewardActivityType)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="GOOGLE_REVIEW">GOOGLE_REVIEW</option>
                <option value="INSTAGRAM_FOLLOW">INSTAGRAM_FOLLOW</option>
                <option value="INSTAGRAM_STORY">INSTAGRAM_STORY</option>
                <option value="VISIT_VERIFICATION">VISIT_VERIFICATION</option>
              </select>
            </div>
            <input
              type="text"
              required
              placeholder="Activity Title"
              value={actTitle}
              onChange={(e) => setActTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Instructions for customer"
              value={actDesc}
              onChange={(e) => setActDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="url"
              placeholder="External URL (optional)"
              value={actUrl}
              onChange={(e) => setActUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingActivity(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                Save Step
              </button>
            </div>
          </form>
        </div>
      )}

      {editingCustomerProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveCustomerModal} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-navy">Customer Loyalty Profile</h3>
            <input
              type="tel"
              required
              placeholder="10-digit Mobile"
              value={custEditPhone}
              onChange={(e) => setCustEditPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
            />
            <input
              type="text"
              placeholder="Customer Name"
              value={custEditName}
              onChange={(e) => setCustEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Stamps</label>
                <input
                  type="number"
                  min={0}
                  value={custEditStamps}
                  onChange={(e) => setCustEditStamps(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Visits</label>
                <input
                  type="number"
                  min={0}
                  value={custEditVisits}
                  onChange={(e) => setCustEditVisits(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Cycle</label>
                <input
                  type="number"
                  min={1}
                  value={custEditCycle}
                  onChange={(e) => setCustEditCycle(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <select
              value={custEditStatus}
              onChange={(e) => setCustEditStatus(e.target.value as RewardStatus)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="UNLOCKED">UNLOCKED</option>
              <option value="REDEEMED">REDEEMED</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCustomerProfile(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white">
                Save Profile
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || "Confirm"}
        message={confirmDialog?.message || ""}
        confirmLabel={confirmDialog?.confirmLabel || "Confirm"}
        destructive={confirmDialog?.destructive}
        loading={isProcessingAction}
        onConfirm={async () => {
          const action = confirmDialog?.onConfirm;
          setConfirmDialog(null);
          if (action) await action();
        }}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
}
