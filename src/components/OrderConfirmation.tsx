import type { OrderDetails } from "../types";
import { getWhatsAppUrl, formatWhatsAppOrderMessage } from "../utils/orderUtils";

interface Props {
  order: OrderDetails;
  cafeName: string;
  currencySymbol?: string;
  whatsappNumber?: string | null;
  onNewOrder: () => void;
}

export function OrderConfirmation({
  order,
  cafeName,
  currencySymbol = "₹",
  whatsappNumber,
  onNewOrder,
}: Props) {
  const whatsAppUrl = getWhatsAppUrl(
    formatWhatsAppOrderMessage(order, cafeName, currencySymbol),
    whatsappNumber
  );

  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-4 py-8 text-center animate-[fadeIn_0.3s_ease]">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-sm">
        <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <h1 className="font-display text-2xl font-bold text-navy">Order Placed!</h1>
      <p className="mt-1 text-xs text-slate-500">
        Your order has been sent to {cafeName}. Track its live status in the Orders tab.
      </p>

      <div className="mt-6 w-full max-w-[380px] rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="text-left">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Order ID</span>
            <div className="font-mono text-base font-bold text-blueink">{order.orderId}</div>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Table</span>
            <div className="rounded-md bg-blue-50 px-2.5 py-0.5 text-sm font-bold text-blueink">
              Table {order.tableNumber}
            </div>
          </div>
        </div>

        <div className="my-3 text-left text-xs text-slate-600">
          <div><span className="font-semibold text-slate-800">Customer:</span> {order.customer.name} ({order.customer.phone})</div>
          <div><span className="font-semibold text-slate-800">Time:</span> {order.orderTime}</div>
        </div>

        <div className="my-3 rounded-lg bg-slate-50 p-3 text-left text-xs">
          <div className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Items ({order.lines.length})</div>
          {order.lines.map((l, idx) => (
            <div key={`${l.item.id}-${idx}`} className="flex justify-between py-0.5 text-slate-700">
              <span>{l.quantity} × {l.item.name}</span>
              <span className="font-semibold">
                {currencySymbol}
                {l.lineTotal}
              </span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-slate-200/60 pt-1.5 font-bold text-slate-900">
            <span>Total</span>
            <span className="text-blueink">
              {currencySymbol}
              {order.totalAmount}
            </span>
          </div>
        </div>
      </div>

      {whatsAppUrl && (
        <div className="mt-5 w-full max-w-[380px] rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          ⚠️ <strong>Important:</strong> If WhatsApp didn't open automatically, please tap the button below and press <strong>SEND</strong> in WhatsApp so the cafe receives your order!
        </div>
      )}

      <div className="mt-6 flex w-full max-w-[380px] flex-col gap-2.5">
        {whatsAppUrl && (
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md transition-transform active:scale-[0.99] hover:bg-emerald-700"
          >
            <span>Open WhatsApp Again</span>
          </a>
        )}

        <button
          onClick={onNewOrder}
          className="w-full rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          View Live Orders / Order More
        </button>
      </div>
    </div>
  );
}
