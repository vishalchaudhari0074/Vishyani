interface Props {
  totalItems: number;
  subtotal: number;
  currencySymbol?: string;
  onOpen: () => void;
  hasBottomNav?: boolean;
}

export function CartBar({
  totalItems,
  subtotal,
  currencySymbol = "₹",
  onOpen,
  hasBottomNav = true,
}: Props) {
  if (totalItems === 0) return null;

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 px-4 pb-3 pt-3 bg-gradient-to-t from-paper via-paper/95 to-transparent transition-all ${
        hasBottomNav ? "bottom-16" : "bottom-0"
      }`}
    >
      <button
        onClick={onOpen}
        className="flex w-full animate-[slideUp_0.25s_ease] items-center justify-between rounded-2xl bg-navy px-4 py-3.5 text-white shadow-[0_10px_30px_rgba(19,32,67,0.28)] hover:opacity-95 transition-all"
      >
        <span className="flex items-center gap-2.5 text-sm font-semibold">
          🛒
          <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-slate-900">
            {totalItems}
          </span>
          item{totalItems > 1 ? "s" : ""} in cart
        </span>
        <span className="text-[15px] font-bold">
          {currencySymbol}
          {subtotal} ›
        </span>
      </button>
    </div>
  );
}
