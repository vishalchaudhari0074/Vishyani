import type { CartLine, CustomerInfo } from "../types";

interface Props {
  tableNumber: number;
  customer: CustomerInfo;
  lines: CartLine[];
  subtotal: number;
  totalAmount: number;
  currencySymbol?: string;
  hasWhatsApp?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  notes?: string;
  onNotesChange?: (notes: string) => void;
  onConfirmSendWhatsApp: () => void;
  onEditOrder: () => void;
  onEditCustomer: () => void;
}

export function OrderReviewModal({
  tableNumber,
  customer,
  lines,
  subtotal,
  totalAmount,
  currencySymbol = "₹",
  hasWhatsApp = true,
  isSubmitting = false,
  submitError = null,
  notes = "",
  onNotesChange,
  onConfirmSendWhatsApp,
  onEditOrder,
  onEditCustomer,
}: Props) {
  return (
    <>
      <div
        className="fixed inset-0 z-40 animate-[fadeIn_0.2s_ease] bg-[rgba(6,9,20,0.5)]"
        onClick={onEditOrder}
      />
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-0 left-1/2 z-50 flex max-h-[90vh] w-full max-w-[480px] -translate-x-1/2 flex-col rounded-t-[20px] bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.25)]"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-200" />

        <div className="flex items-center justify-between border-b border-slate-100 px-5 pb-3 pt-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blueink">
                🪑 Table {tableNumber}
              </span>
            </div>
            <h2 className="font-display text-[19px] font-bold text-navy">Confirm Your Order</h2>
          </div>
          <button
            aria-label="Edit Order"
            onClick={onEditOrder}
            className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-500 hover:bg-slate-200"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {submitError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              {submitError}
            </div>
          )}

          <div className="mb-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Customer Details</span>
              <button
                onClick={onEditCustomer}
                className="text-xs font-semibold text-blueink underline"
              >
                Edit
              </button>
            </div>
            <div className="mt-2 text-sm">
              <div className="font-semibold text-slate-800">{customer.name}</div>
              <div className="text-xs font-mono text-slate-500">+91 {customer.phone}</div>
            </div>
          </div>

          <div className="mb-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Order Items</div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-3.5 bg-white">
              {lines.map((l) => (
                <div key={l.item.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm border text-[8px] font-bold ${
                        l.item.isVeg ? "border-emerald-600 text-emerald-600" : "border-red-600 text-red-600"
                      }`}
                    >
                      ●
                    </span>
                    <span className="font-medium text-slate-800">
                      {l.quantity} × {l.item.name}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-900">
                    {currencySymbol}
                    {l.lineTotal}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {onNotesChange && (
            <div className="mb-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="order-notes-input"
                  className="text-xs font-bold uppercase tracking-wider text-slate-400"
                >
                  Special Instructions (Optional)
                </label>
                <span className="text-[11px] font-medium text-slate-400">
                  {notes.length}/250
                </span>
              </div>
              <textarea
                id="order-notes-input"
                rows={2}
                maxLength={250}
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                placeholder="e.g. Less spicy, no ice, extra napkins..."
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blueink/15"
              />
            </div>
          )}

          <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Subtotal</span>
              <span>
                {currencySymbol}
                {subtotal}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-200/60 pt-2 text-base font-bold text-navy">
              <span>Total Amount</span>
              <span className="text-lg text-blueink">
                {currencySymbol}
                {totalAmount}
              </span>
            </div>
          </div>

          {hasWhatsApp && (
            <div className="mt-3.5 rounded-lg bg-emerald-50 p-2.5 text-center text-xs text-emerald-800">
              💬 Tapping below will save your order and open WhatsApp with your formatted order!
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-5 pb-5 pt-3.5">
          <button
            onClick={onConfirmSendWhatsApp}
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg transition-transform active:scale-[0.99] hover:bg-emerald-700 disabled:opacity-60 disabled:pointer-events-none"
          >
            {isSubmitting ? (
              <span>Creating Order...</span>
            ) : (
              <span>{hasWhatsApp ? "Send Order on WhatsApp" : "Place Order"}</span>
            )}
          </button>

          <button
            onClick={onEditOrder}
            className="mt-2.5 w-full py-2 text-center text-xs font-semibold text-slate-500"
          >
            ← Edit Order
          </button>
        </div>
      </div>
    </>
  );
}
