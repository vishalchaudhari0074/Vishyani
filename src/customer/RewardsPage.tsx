import { useState, useEffect, useCallback, useRef } from "react";
import type {
  CustomerInfo,
  RewardCampaign,
  RewardActivity,
  CustomerRewardState,
  RewardVerificationRequest,
  RewardStampHistory,
  RewardActivityType,
} from "../types";
import {
  fetchCustomerRewardContext,
  submitRewardVerificationRequest,
} from "../services/rewardService";
import { fetchCustomerOrders } from "../services/orderService";
import { getTodayDateString } from "../utils/dateUtils";
import { isValidCustomerName, isValidIndianPhone, normalizeIndianPhone } from "../utils/orderUtils";

interface Props {
  cafeName: string;
  cafePublicCode: string;
  tableToken: string;
  customerInfo?: CustomerInfo;
  tableNumber: number;
  onGoToMenu: () => void;
  onGoToOrders: () => void;
  onSaveCustomerInfo?: (info: CustomerInfo) => void;
}

const activityIcons: Record<RewardActivityType, string> = {
  GOOGLE_REVIEW: "⭐",
  INSTAGRAM_FOLLOW: "📸",
  INSTAGRAM_STORY: "📸",
  VISIT_VERIFICATION: "🎁",
};

export function RewardsPage({
  cafeName,
  cafePublicCode,
  tableToken,
  customerInfo,
  tableNumber,
  onGoToMenu,
  onGoToOrders,
  onSaveCustomerInfo,
}: Props) {
  const [campaign, setCampaign] = useState<RewardCampaign | null>(null);
  const [activities, setActivities] = useState<RewardActivity[]>([]);
  const [rewardProfile, setRewardProfile] = useState<CustomerRewardState | null>(null);
  const [activeRequest, setActiveRequest] = useState<RewardVerificationRequest | undefined>(undefined);
  const [stampHistory, setStampHistory] = useState<RewardStampHistory[]>([]);
  const [allRequests, setAllRequests] = useState<RewardVerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [disabledNotice, setDisabledNotice] = useState<string | null>(null);

  const prevCycleRef = useRef<number | null>(null);
  const [cycleBanner, setCycleBanner] = useState<string | null>(null);
  const [todayDateStr, setTodayDateStr] = useState<string>(getTodayDateString());

  const [phoneInput, setPhoneInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [phoneFormError, setPhoneFormError] = useState<string | null>(null);
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const customerPhone = customerInfo?.phone ? normalizeIndianPhone(customerInfo.phone) : "";

  const loadData = useCallback(async () => {
    try {
      const res = await fetchCustomerRewardContext({
        cafePublicCode,
        tableToken,
        customerPhone,
      });

      if (res.disabled) {
        setDisabledNotice(res.error || "Rewards are not enabled for this cafe.");
        return;
      }

      setDisabledNotice(null);
      setCampaign(res.campaign);
      setActivities(res.activities);

      if (customerPhone) {
        const nextCycle = res.profile?.cycleNumber ?? 1;
        if (prevCycleRef.current !== null && nextCycle > prevCycleRef.current) {
          setClaimFeedback(null);
          setCycleBanner(
            `🎉 Congratulations! Cycle ${prevCycleRef.current} is complete! You have started Cycle ${nextCycle}.`
          );
        }
        prevCycleRef.current = nextCycle;

        setRewardProfile(res.profile);
        setActiveRequest(res.activeRequest || undefined);
        setStampHistory(res.stampHistory);
        setAllRequests(res.allRequests);
      }
    } catch (err) {
      console.error("Error loading rewards data:", err);
    } finally {
      setLoading(false);
    }
  }, [cafePublicCode, tableToken, customerPhone]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadData();
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [loadData]);

  useEffect(() => {
    const midnightInterval = setInterval(() => {
      const realToday = getTodayDateString();
      if (realToday !== todayDateStr) {
        setTodayDateStr(realToday);
        loadData();
      }
    }, 5000);
    return () => clearInterval(midnightInterval);
  }, [todayDateStr, loadData]);

  const handleSavePhoneProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneFormError(null);

    if (!isValidCustomerName(nameInput)) {
      setPhoneFormError("Please enter a valid name (2-50 characters).");
      return;
    }
    if (!isValidIndianPhone(phoneInput)) {
      setPhoneFormError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    const clean = normalizeIndianPhone(phoneInput);
    const newInfo: CustomerInfo = {
      name: nameInput.trim(),
      phone: clean,
    };
    if (onSaveCustomerInfo) {
      onSaveCustomerInfo(newInfo);
    }
  };

  if (disabledNotice) {
    return (
      <div className="flex-1 px-4 pb-28 pt-8 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="text-3xl mb-2">🎁</div>
          <h2 className="font-display text-lg font-bold text-navy">Rewards Unavailable</h2>
          <p className="mt-1 text-xs text-slate-500">{disabledNotice}</p>
          <button
            onClick={onGoToMenu}
            className="mt-4 rounded-xl bg-blueink px-5 py-2.5 text-xs font-bold text-white"
          >
            Back to Menu
          </button>
        </div>
      </div>
    );
  }

  const requiredVisits = campaign ? campaign.requiredVisits : 5;
  const currentStampCount = rewardProfile ? rewardProfile.currentStampCount : 0;
  const isUnlocked = rewardProfile?.status === "UNLOCKED" || currentStampCount >= requiredVisits;
  const currentVisitNumber = rewardProfile
    ? Math.min(rewardProfile.currentVisitCount + 1, requiredVisits)
    : 1;

  const currentActivity: RewardActivity = activities.find((a) => a.visitNumber === currentVisitNumber) || {
    id: `default-${currentVisitNumber}`,
    rewardId: campaign?.id || "",
    visitNumber: currentVisitNumber,
    activityType: "VISIT_VERIFICATION",
    title: `Keep Visiting ${cafeName}`,
    description: "Complete your order during this visit and request your digital visit stamp.",
    isActive: true,
  };

  const handleOpenSocialLink = (url?: string) => {
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleSubmitClaim = async () => {
    if (!customerPhone || !customerInfo) {
      setClaimFeedback({ type: "error", message: "Please save your mobile number to claim rewards." });
      return;
    }

    if (isUnlocked) {
      setClaimFeedback({
        type: "error",
        message: `🎉 Cycle ${rewardProfile?.cycleNumber || 1} reward is unlocked! Show this screen to ${cafeName} staff to redeem.`,
      });
      return;
    }

    setIsSubmittingClaim(true);
    setClaimFeedback(null);

    try {
      const orders = await fetchCustomerOrders(cafePublicCode, tableToken, customerPhone);
      const latestOrder = orders.length > 0 ? orders[0] : undefined;

      const res = await submitRewardVerificationRequest({
        cafePublicCode,
        tableToken,
        customerPhone,
        customerName: customerInfo.name || "Customer",
        visitNumber: currentVisitNumber,
        activityType: currentActivity.activityType,
        orderNumber: latestOrder?.orderId,
      });

      if (res.success) {
        setClaimFeedback({
          type: "success",
          message: "⏳ Verification request submitted successfully! Our team will verify it shortly.",
        });
        await loadData();
      } else {
        setClaimFeedback({
          type: "error",
          message: res.message || "Could not submit verification request.",
        });
      }
    } catch {
      setClaimFeedback({ type: "error", message: "Network error. Please try again." });
    } finally {
      setIsSubmittingClaim(false);
    }
  };

  const latestRequestForCurrentVisit = allRequests.find(
    (r) => r.visitNumber === currentVisitNumber && r.cycleNumber === (rewardProfile?.cycleNumber || 1)
  );

  return (
    <div className="flex-1 px-4 pb-28 pt-4">
      <div className="rounded-2xl bg-gradient-to-br from-navy via-slate-900 to-navy p-5 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -right-8 -bottom-8 h-32 w-32 rounded-full bg-gold/10 blur-xl pointer-events-none" />

        <div className="flex items-center justify-between">
          <div>
            <span className="rounded-md bg-gold/20 px-2 py-0.5 text-[10px] font-black uppercase text-gold border border-gold/30">
              {cafeName.toUpperCase()} REWARDS
            </span>
            <div className="flex items-center gap-2 mt-1">
              <h1 className="font-display text-2xl font-bold text-white">
                Hello {customerInfo?.name || "Guest"} 👋
              </h1>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-slate-200">
                🪑 Table {tableNumber}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {customerPhone ? `+91 ${customerPhone}` : `Visit ${cafeName} & collect digital stamps`}
            </p>
          </div>

          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/20 text-3xl border border-gold/30 shadow-inner">
            🎁
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-white/10 p-4 backdrop-blur-md border border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-200">Your Reward Progress</span>
            <span className="font-mono text-sm font-black text-gold">
              {currentStampCount} / {requiredVisits} Visits
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between px-1">
            {Array.from({ length: requiredVisits }, (_, i) => i + 1).map((stampNo) => {
              const isStamped = stampNo <= currentStampCount;
              return (
                <div key={stampNo} className="flex flex-col items-center gap-1">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-black transition-all ${
                      isStamped
                        ? "bg-gold text-navy shadow-[0_0_12px_rgba(234,179,8,0.6)] scale-105"
                        : "bg-white/15 text-white/50 border border-white/20"
                    }`}
                  >
                    {isStamped ? "✓" : stampNo}
                  </div>
                  <span className="text-[9px] font-bold text-slate-300">V{stampNo}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-3 text-center text-xs font-semibold text-gold/90">
            {rewardProfile?.status === "UNLOCKED" ? (
              <span className="animate-pulse text-amber-300 font-bold">
                🎉 REWARD UNLOCKED! Enjoy your free reward!
              </span>
            ) : requiredVisits - currentStampCount > 0 ? (
              <span>
                {requiredVisits - currentStampCount} more verified visit
                {requiredVisits - currentStampCount > 1 ? "s" : ""} to unlock your reward.
              </span>
            ) : (
              <span>All stamps completed!</span>
            )}
          </div>
        </div>
      </div>

      {cycleBanner && (
        <div className="mt-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 shadow-sm flex items-center justify-between text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-bold">
            <span>🎉</span>
            <span>{cycleBanner}</span>
          </div>
          <button onClick={() => setCycleBanner(null)} className="text-xs font-bold text-emerald-700">
            ✕
          </button>
        </div>
      )}

      {!customerPhone ? (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📱</span>
            <div>
              <h3 className="font-display text-sm font-bold text-navy">Register Your Phone Number</h3>
              <p className="text-xs text-slate-600">
                Enter your mobile number to track your {cafeName} visits and earn digital stamps!
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePhoneProfile} className="mt-4 space-y-3">
            {phoneFormError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs font-semibold text-rose-700">
                {phoneFormError}
              </div>
            )}
            <div>
              <label htmlFor="reward-reg-name" className="text-[11px] font-bold uppercase text-slate-500">
                Your Name
              </label>
              <input
                id="reward-reg-name"
                type="text"
                required
                placeholder="Enter your name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs focus:border-blueink focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="reward-reg-phone" className="text-[11px] font-bold uppercase text-slate-500">
                10-Digit Mobile Number
              </label>
              <input
                id="reward-reg-phone"
                type="tel"
                required
                maxLength={10}
                placeholder="e.g. 9876543210"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs focus:border-blueink focus:outline-none font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-blueink py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700"
            >
              Start Earning Stamps →
            </button>
          </form>
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-xs font-semibold text-slate-400">
          Loading your rewards details...
        </div>
      ) : !campaign ? (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          No active reward campaign is configured for {cafeName} right now.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {rewardProfile?.status === "UNLOCKED" && (
            <div className="rounded-2xl border-2 border-gold bg-gradient-to-br from-amber-500 via-amber-400 to-amber-600 p-5 text-slate-900 shadow-2xl">
              <div className="text-center">
                <div className="text-4xl">🎉 ☕ 🎉</div>
                <h2 className="mt-2 font-display text-xl font-black text-white uppercase tracking-wide">
                  REWARD UNLOCKED!
                </h2>
                <div className="mt-1 inline-block rounded-full bg-navy px-4 py-1 text-sm font-black text-gold shadow-md">
                  {campaign.name}
                </div>
                <p className="mt-2 text-xs font-medium text-slate-900">{campaign.description}</p>
                <div className="mt-4 rounded-xl bg-white/90 p-3 text-xs font-bold text-navy shadow-inner border border-white">
                  📍 Show this screen to {cafeName} staff at the counter to redeem your free reward!
                </div>
              </div>
            </div>
          )}

          {isUnlocked ? (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-3xl">🎉</span>
                <div>
                  <h3 className="font-display text-base font-bold text-amber-900">
                    Cycle {rewardProfile?.cycleNumber || 1} Reward Complete!
                  </h3>
                  <p className="text-xs text-amber-800">
                    You have earned all {requiredVisits} stamps for Cycle {rewardProfile?.cycleNumber || 1}.
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-white p-3 text-xs text-slate-700 font-medium border border-amber-200">
                Show this screen to {cafeName} staff to redeem your free reward. Once redeemed, your next cycle starts automatically!
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-blueink">
                    YOUR CURRENT VISIT
                  </span>
                  <h2 className="font-display text-lg font-bold text-navy">
                    Visit {currentVisitNumber} Reward Activity
                  </h2>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blueink border border-blue-200">
                  Visit {currentVisitNumber}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
                  <span className="text-xl">{activityIcons[currentActivity.activityType] || "🎁"}</span>
                  <span>{currentActivity.title}</span>
                </div>

                {currentActivity.description && (
                  <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 border border-slate-100 leading-relaxed">
                    {currentActivity.description}
                  </div>
                )}

                {currentActivity.externalUrl && (
                  <button
                    type="button"
                    onClick={() => handleOpenSocialLink(currentActivity.externalUrl)}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold text-white shadow-md transition-opacity hover:opacity-95 ${
                      currentActivity.activityType === "GOOGLE_REVIEW"
                        ? "bg-amber-500"
                        : "bg-gradient-to-r from-purple-600 via-pink-600 to-amber-500"
                    }`}
                  >
                    <span>{activityIcons[currentActivity.activityType]}</span>
                    <span>{currentActivity.title}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSubmittingClaim || Boolean(activeRequest)}
                  onClick={handleSubmitClaim}
                  className={`w-full rounded-xl py-3 text-xs font-bold transition-all ${
                    activeRequest
                      ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                      : "bg-navy text-white hover:bg-slate-800 shadow-md"
                  }`}
                >
                  {isSubmittingClaim
                    ? "Submitting Request..."
                    : activeRequest
                    ? "⏳ Verification Request Pending"
                    : "Request Reward Verification"}
                </button>
              </div>

              {activeRequest && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                  <span className="text-lg">⏳</span>
                  <div>
                    <div className="font-bold">Verification Pending</div>
                    <div className="mt-0.5 text-[11px] text-amber-800">
                      Your reward request for Visit {activeRequest.visitNumber} has been submitted. {cafeName} staff will verify it shortly.
                    </div>
                  </div>
                </div>
              )}

              {latestRequestForCurrentVisit?.requestStatus === "REJECTED" && !activeRequest && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-rose-700">
                    <span>❌</span> Verification Not Approved
                  </div>
                  <p className="text-[11px] text-rose-800">
                    Reason: {latestRequestForCurrentVisit.rejectionReason || "Could not verify activity."}
                  </p>
                </div>
              )}

              {claimFeedback && (
                <div
                  className={`mt-3 rounded-xl p-3 text-xs font-semibold ${
                    claimFeedback.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-rose-50 text-rose-800 border border-rose-200"
                  }`}
                >
                  {claimFeedback.message}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h2 className="font-display text-sm font-bold text-navy uppercase tracking-wider mb-3">
              YOUR {cafeName.toUpperCase()} JOURNEY
            </h2>

            <div className="space-y-2.5">
              {Array.from({ length: Math.max(requiredVisits, currentVisitNumber) }, (_, i) => i + 1).map(
                (vNum) => {
                  const isVerified = vNum <= currentStampCount;
                  const isCurrent = vNum === currentVisitNumber;
                  const reqForV = allRequests.find(
                    (r) => r.visitNumber === vNum && r.cycleNumber === (rewardProfile?.cycleNumber || 1)
                  );
                  const isPending = reqForV?.requestStatus === "PENDING";
                  const act = activities.find((a) => a.visitNumber === vNum);
                  const title = act ? `Visit ${vNum} — ${act.title}` : `Visit ${vNum} — Visit Verification`;

                  return (
                    <div
                      key={vNum}
                      className={`flex items-center justify-between rounded-xl p-3 text-xs border transition-colors ${
                        isVerified
                          ? "border-emerald-200 bg-emerald-50/60"
                          : isCurrent
                          ? "border-blue-200 bg-blue-50/60 font-bold"
                          : "border-slate-100 bg-slate-50/50 text-slate-400"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-base">
                          {isVerified ? "✓" : isPending ? "⏳" : isCurrent ? "👉" : "○"}
                        </span>
                        <div>
                          <div
                            className={
                              isVerified
                                ? "font-bold text-emerald-900"
                                : isCurrent
                                ? "font-bold text-blueink"
                                : "text-slate-500"
                            }
                          >
                            {title}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {isVerified
                              ? "Verified & Stamp Granted"
                              : isPending
                              ? "Verification Request Pending"
                              : isCurrent
                              ? "Active Visit Activity"
                              : "Locked"}
                          </div>
                        </div>
                      </div>

                      <div>
                        {isVerified && (
                          <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
                            STAMPED
                          </span>
                        )}
                        {isPending && (
                          <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-black text-white">
                            PENDING
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {stampHistory.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h2 className="font-display text-sm font-bold text-navy uppercase tracking-wider mb-3">
                REWARD HISTORY
              </h2>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50 px-3">
                {stampHistory.map((h) => (
                  <div key={h.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-bold text-slate-800">
                        {h.action === "REWARD_UNLOCKED"
                          ? "🎁 Reward Unlocked!"
                          : h.action === "REWARD_REDEEMED"
                          ? "🎉 Reward Redeemed"
                          : `⭐ Visit ${h.visitNumber} Stamp`}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Cycle {h.cycleNumber} • {new Date(h.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        h.action === "REWARD_UNLOCKED"
                          ? "bg-amber-100 text-amber-800"
                          : h.action === "REWARD_REDEEMED"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {h.action === "REWARD_UNLOCKED"
                        ? "UNLOCKED"
                        : h.action === "REWARD_REDEEMED"
                        ? "REDEEMED"
                        : "APPROVED"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={onGoToMenu}
              className="flex-1 rounded-xl bg-slate-100 py-3 text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors"
            >
              🍽️ Food Menu
            </button>
            <button
              onClick={onGoToOrders}
              className="flex-1 rounded-xl bg-blue-50 py-3 text-xs font-bold text-blueink hover:bg-blue-100 transition-colors"
            >
              📜 My Orders
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
