import type { CustomerInfo } from "../types";

interface Props {
  customerInfo?: CustomerInfo;
  tableNumber: number;
  cafeName: string;
  tagline: string;
  openingHours?: string | null;
  contactNumber?: string | null;
  whatsappNumber?: string | null;
  address?: string | null;
  rewardsEnabled?: boolean;
  onGoToMenu: () => void;
  onGoToOrders: () => void;
  onGoToRewards?: () => void;
}

export function AccountPage({
  customerInfo,
  tableNumber,
  cafeName,
  tagline,
  openingHours,
  contactNumber,
  whatsappNumber,
  address,
  rewardsEnabled = true,
  onGoToMenu,
  onGoToOrders,
  onGoToRewards,
}: Props) {
  const telHref = contactNumber ? `tel:${contactNumber.replace(/[^\d+]/g, "")}` : null;
  const waDigits = whatsappNumber ? whatsappNumber.replace(/\D/g, "") : "";
  const waHref = waDigits.length >= 10
    ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}`
    : null;
  return (
    <div className="flex-1 px-4 pb-24 pt-4">
      <div className="rounded-2xl bg-gradient-to-br from-navy via-navy/95 to-slate-900 p-5 text-white shadow-lg">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/20 text-2xl font-bold text-gold border border-gold/30">
            👤
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Customer Profile
            </div>
            <h1 className="font-display text-xl font-bold text-white">
              {customerInfo?.name || "Guest Customer"}
            </h1>
            <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-slate-200">
              <span>🪑 Table {tableNumber}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-display text-sm font-bold text-navy uppercase tracking-wider">
            ACCOUNT DETAILS
          </h2>

          <div className="space-y-4">
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-400">Customer Name</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {customerInfo?.name ? customerInfo.name : "Not specified yet"}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase text-slate-400">Contact Number</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                {customerInfo?.phone ? `+91 ${customerInfo.phone}` : "Not specified yet"}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase text-slate-400">Active Table Session</div>
              <div className="mt-1 text-sm font-semibold text-blueink">Table #{tableNumber}</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h3 className="text-xs font-bold uppercase text-slate-400 mb-3">Quick Actions</h3>
          <div className={`grid gap-2 ${rewardsEnabled ? "grid-cols-3" : "grid-cols-2"}`}>
            <button
              onClick={onGoToMenu}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-3 text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors"
            >
              🍽️ Menu
            </button>
            <button
              onClick={onGoToOrders}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 py-3 text-xs font-bold text-blueink hover:bg-blue-100 transition-colors"
            >
              📜 Orders
            </button>
            {rewardsEnabled && onGoToRewards && (
              <button
                onClick={onGoToRewards}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 py-3 text-xs font-bold text-amber-800 hover:bg-amber-100 transition-colors border border-amber-200"
              >
                🎁 Rewards
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/60 bg-slate-50 p-4 text-center text-xs text-slate-500 space-y-1.5">
          <div className="font-bold text-navy">{cafeName}</div>
          <div>{tagline}</div>
          {address && <div className="text-[11px] text-slate-500">{address}</div>}
          {openingHours && <div className="text-[11px] text-slate-400">Hours: {openingHours}</div>}
          {(telHref || waHref) && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {telHref && (
                <a
                  href={telHref}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-navy hover:bg-slate-100"
                >
                  📞 {contactNumber}
                </a>
              )}
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  💬 WhatsApp
                </a>
              )}
            </div>
          )}
          <div className="pt-2 text-[10px] text-slate-400">
            © {new Date().getFullYear()} Vishyani
          </div>
        </div>
      </div>
    </div>
  );
}
