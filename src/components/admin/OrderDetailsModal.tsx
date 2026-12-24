import type { OrderDetails, OrderStatus } from "../../types";
import { formatOrderDateTime } from "../../utils/dateUtils";

interface Props {
  order: OrderDetails;
  currencySymbol?: string;
  onUpdateStatus: (orderUuid: string, status: OrderStatus) => void;
  onDeleteOrder?: (orderUuid: string) => void;
  onClose: () => void;
}

const statusColors: Record<OrderStatus, { bg: string; text: string; border: string }> = {
  New: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-300" },
  Accepted: { bg: "bg-blue-50", text: "text-blue-800", border: "border-blue-300" },
  Preparing: { bg: "bg-purple-50", text: "text-purple-800", border: "border-purple-300" },
  Ready: { bg: "bg-teal-50", text: "text-teal-800", border: "border-teal-300" },
  Completed: { bg: "bg-emerald-50", text: "text-emerald-800", border: "border-emerald-300" },
  Cancelled: { bg: "bg-rose-50", text: "text-rose-800", border: "border-rose-300" },
};

export function OrderDetailsModal({
  order,
  currencySymbol = "₹",
  onUpdateStatus,
  onDeleteOrder,
  onClose,
}: Props) {
  const currentStatus: OrderStatus = order.status || "New";
  const badgeStyle = statusColors[currentStatus] || statusColors.New;
  const targetId = order.id || order.orderId;

  return (
    <>
      <div
        className="fixed inset-0 z-40 animate-[fadeIn_0.2s_ease] bg-[rgba(6,9,20,0.5)]"
        onClick={onClose}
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
              <span className="font-mono text-sm font-bold text-blueink">{order.orderId}</span>
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-bold ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
              >
                {currentStatus}
              </span>
            </div>
            <h2 className="font-display text-lg font-bold text-navy">Order Details</h2>
          </div>
          <button
            aria-label="Close"
            onClick={onClose}
            className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-500 hover:bg-slate-200"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-4 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Table Identification</span>
              <span className="rounded-md bg-blueink px-2.5 py-0.5 text-xs font-black text-white">
                {order.tableName || `Table ${order.tableNumber}`}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">Customer:</span> {order.customer.name}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Phone:</span> +91 {order.customer.phone}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Date & Time:</span> {formatOrderDateTime(order)}
              </div>
            </div>
          </div>

          <div className="mb-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Ordered Items</div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-white px-3.5">
              {order.lines.map((l, index) => (
                <div key={index} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-medium text-slate-800">
                    {l.item.name} × {l.quantity}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {currencySymbol}
                    {l.lineTotal}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-3.5">
            <span className="text-sm font-bold text-slate-700">Total Amount</span>
            <span className="text-lg font-black text-blueink">
              {currencySymbol}
              {order.totalAmount}
            </span>
          </div>

          {order.notes && order.notes.trim().length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Special Instructions
              </div>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-amber-950">
                {order.notes}
              </p>
            </div>
          )}

          <div className="mt-5">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Update Order Status
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["Accepted", "Preparing", "Ready", "Completed"] as OrderStatus[]).map((st) => (
                <button
                  key={st}
                  onClick={() => onUpdateStatus(targetId, st)}
                  className={`rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                    currentStatus === st
                      ? "bg-blueink text-white border-blueink"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {st === "Accepted"
                    ? "Accept Order"
                    : st === "Ready"
                    ? "Ready for Table"
                    : st === "Completed"
                    ? "Complete Order"
                    : "Preparing"}
                </button>
              ))}
            </div>

            <div className="mt-2 flex gap-2">
              <button
                onClick={() => onUpdateStatus(targetId, "Cancelled")}
                className="flex-1 rounded-xl border border-amber-200 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
              >
                Cancel Order
              </button>
              {onDeleteOrder && (
                <button
                  onClick={() => onDeleteOrder(targetId)}
                  className="flex-1 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  🗑️ Delete Order
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
