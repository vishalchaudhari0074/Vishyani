interface Props {
  reason?: string;
  onAdminClick?: () => void;
  onHomeClick?: () => void;
}

/**
 * Shown when a QR code is missing, invalid, revoked, or belongs to a suspended cafe/table.
 */
export function InvalidTable({ reason, onAdminClick, onHomeClick }: Props) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-7 py-12 text-center">
      <div className="mb-1.5 text-4xl">🪑❓</div>
      <h1 className="font-display text-xl font-bold text-navy">Table QR Unavailable</h1>
      <p className="max-w-[300px] text-sm leading-relaxed text-slate-500">
        {reason || "Please scan the active QR code placed on your cafe table to view the menu."}
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {onHomeClick && (
          <button
            type="button"
            onClick={onHomeClick}
            className="rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            Back to Vishyani Home
          </button>
        )}
        {onAdminClick && (
          <button
            type="button"
            onClick={onAdminClick}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-navy"
          >
            Staff / Admin Portal →
          </button>
        )}
      </div>
    </div>
  );
}
