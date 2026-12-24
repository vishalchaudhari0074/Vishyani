import { useState, useMemo } from "react";
import type { CafeTableWithQR } from "../../types/saas";
import {
  createDynamicCafeTable,
  updateCafeTable,
  archiveCafeTable,
  regenerateTableQR,
} from "../../services/tableQrService";
import { ConfirmModal } from "../ui/ConfirmModal";

interface Props {
  cafeId: string;
  cafePublicCode: string;
  maxTablesAllowed: number;
  tables: CafeTableWithQR[];
  canManageTables: boolean;
  canManageQr: boolean;
  onRefresh: () => Promise<void>;
  onOpenQrPage: () => void;
}

export function TablesAndQRTab({
  cafeId,
  cafePublicCode,
  maxTablesAllowed,
  tables,
  canManageTables,
  canManageQr,
  onRefresh,
  onOpenQrPage,
}: Props) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "Available" | "Occupied" | "active_orders">("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<CafeTableWithQR | null>(null);
  const [tableNumberInput, setTableNumberInput] = useState<number>(tables.length + 1);
  const [tableNameInput, setTableNameInput] = useState("");
  const [capacityInput, setCapacityInput] = useState<number>(4);
  const [isActiveInput, setIsActiveInput] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (statusFilter === "Available" && t.status !== "Available") return false;
      if (statusFilter === "Occupied" && t.status !== "Occupied") return false;
      if (statusFilter === "active_orders" && (t.active_orders_count || 0) === 0) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchesNum = String(t.table_number).includes(q);
        const matchesName = (t.table_name || "").toLowerCase().includes(q);
        if (!matchesNum && !matchesName) return false;
      }
      return true;
    });
  }, [tables, statusFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await createDynamicCafeTable({
      cafeId,
      tableNumber: tableNumberInput,
      tableName: tableNameInput || `Table ${tableNumberInput}`,
      capacity: capacityInput,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not create table." });
      return;
    }
    setIsAddOpen(false);
    setFeedback({ type: "success", message: `Table ${tableNumberInput} and its unique QR token created.` });
    await onRefresh();
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;
    setBusy(true);
    setFeedback(null);
    const res = await updateCafeTable({
      tableId: editingTable.id,
      cafeId,
      tableNumber: tableNumberInput,
      tableName: tableNameInput,
      capacity: capacityInput,
      isActive: isActiveInput,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update table." });
      return;
    }
    setEditingTable(null);
    setFeedback({ type: "success", message: "Table updated." });
    await onRefresh();
  };

  const [archiveConfirm, setArchiveConfirm] = useState<{ table: CafeTableWithQR; activeOrderCount: number } | null>(null);

  const finalizeArchive = async (t: CafeTableWithQR, force: boolean) => {
    setBusy(true);
    setFeedback(null);
    const res = await archiveCafeTable(t.id, force, cafeId);
    setBusy(false);
    setArchiveConfirm(null);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to archive table." });
      return;
    }
    setFeedback({ type: "success", message: `Table ${t.table_number} archived and QR revoked. Historical orders preserved.` });
    await onRefresh();
  };

  const handleArchive = async (t: CafeTableWithQR) => {
    setBusy(true);
    setFeedback(null);
    const res = await archiveCafeTable(t.id, false, cafeId);
    if (res.requiresConfirmation) {
      setBusy(false);
      setArchiveConfirm({ table: t, activeOrderCount: res.activeOrderCount || 0 });
      return;
    }
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to archive table." });
      return;
    }
    setFeedback({ type: "success", message: `Table ${t.table_number} archived and QR revoked. Historical orders preserved.` });
    await onRefresh();
  };

  const handleRegenerateQR = async (t: CafeTableWithQR) => {
    setBusy(true);
    setFeedback(null);
    const res = await regenerateTableQR(t.id, cafeId);
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to regenerate QR." });
      return;
    }
    setFeedback({ type: "success", message: `QR regenerated for Table ${t.table_number} (v${res.version}). Old QR revoked.` });
    await onRefresh();
  };

  const nextAvailableNumber = useMemo(() => {
    const used = new Set(tables.map((t) => t.table_number));
    let n = 1;
    while (used.has(n)) n += 1;
    return n;
  }, [tables]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="font-display text-lg font-bold text-navy">
            Dynamic Tables & QR Status ({tables.length} / {maxTablesAllowed} allowed)
          </h2>
          <p className="text-xs text-slate-500">
            Add unlimited tables within your franchise plan, manage occupancy, and control QR tokens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageQr && (
            <button
              onClick={onOpenQrPage}
              className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blueink hover:bg-blue-100"
            >
              🖨️ Print & Download QR Sheets
            </button>
          )}
          {canManageTables && (
            <button
              disabled={tables.length >= maxTablesAllowed}
              onClick={() => {
                setTableNumberInput(nextAvailableNumber);
                setTableNameInput(`Table ${nextAvailableNumber}`);
                setCapacityInput(4);
                setIsAddOpen(true);
              }}
              className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              + Add Table
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <input
          type="search"
          placeholder="Search by table number or name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-64 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
        />
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {[
            { key: "all", label: `All (${tables.length})` },
            { key: "Available", label: `Available (${tables.filter((t) => t.status === "Available").length})` },
            { key: "Occupied", label: `Occupied (${tables.filter((t) => t.status === "Occupied").length})` },
            { key: "active_orders", label: `Active Orders (${tables.filter((t) => (t.active_orders_count || 0) > 0).length})` },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(f.key as any)}
              className={`rounded-lg px-3 py-1.5 ${
                statusFilter === f.key ? "bg-blueink text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filteredTables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          No tables match your current search or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTables.map((t) => {
            const qrUrl = t.active_qr
              ? `${window.location.origin}/menu/${cafePublicCode}/${t.active_qr.qr_token}`
              : null;

            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-4 shadow-sm bg-white ${
                  t.status === "Occupied"
                    ? "border-amber-300 bg-amber-50/30"
                    : !t.is_active
                    ? "border-slate-200 opacity-65"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-navy">
                        {t.table_name || `Table ${t.table_number}`}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-600">
                        #{t.table_number}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Capacity: {t.capacity} • Active Orders: {t.active_orders_count || 0}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      !t.is_active
                        ? "bg-slate-200 text-slate-600"
                        : t.status === "Occupied"
                        ? "bg-amber-500 text-white"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {!t.is_active ? "Inactive" : t.status}
                  </span>
                </div>

                <div className="mt-3 rounded-xl bg-slate-50 p-2.5 text-[11px] border border-slate-100">
                  {qrUrl ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-slate-600">
                        v{t.active_qr?.version} • {t.active_qr?.qr_token.slice(0, 12)}...
                      </span>
                      <a
                        href={qrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-blueink hover:underline flex-none"
                      >
                        Open Menu ↗
                      </a>
                    </div>
                  ) : (
                    <span className="font-semibold text-rose-600">QR Revoked — Regenerate to allow orders</span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  {canManageQr && (
                    <button
                      disabled={busy}
                      onClick={() => handleRegenerateQR(t)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      🔄 {qrUrl ? "Regenerate QR" : "Issue QR"}
                    </button>
                  )}
                  {canManageTables && (
                    <>
                      <button
                        disabled={busy}
                        onClick={() => {
                          setEditingTable(t);
                          setTableNumberInput(t.table_number);
                          setTableNameInput(t.table_name);
                          setCapacityInput(t.capacity);
                          setIsActiveInput(t.is_active);
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => handleArchive(t)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Archive
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(isAddOpen || editingTable) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={editingTable ? handleUpdate : handleCreate}
            className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-navy">
              {editingTable ? `Edit Table #${editingTable.table_number}` : "Add New Table"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Table Number *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={tableNumberInput}
                  onChange={(e) => setTableNumberInput(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Seats / Capacity</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={capacityInput}
                  onChange={(e) => setCapacityInput(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Display Name / Label</label>
              <input
                type="text"
                value={tableNameInput}
                onChange={(e) => setTableNameInput(e.target.value)}
                placeholder="e.g. Patio 1, VIP Booth"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            {editingTable && (
              <label className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs font-bold text-slate-700">
                <span>Table Active (Accepts QR Orders)</span>
                <input
                  type="checkbox"
                  checked={isActiveInput}
                  onChange={(e) => setIsActiveInput(e.target.checked)}
                  className="h-4 w-4"
                />
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingTable(null);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? "Saving..." : editingTable ? "Save Table" : "Create Table & QR"}
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmModal
        open={Boolean(archiveConfirm)}
        title="Archive Table With Active Orders"
        message={`Table ${archiveConfirm?.table.table_number ?? ""} currently has ${archiveConfirm?.activeOrderCount ?? 0} active order(s). Archiving it will revoke its QR code while preserving all historical orders. Continue?`}
        confirmLabel="Archive Table"
        destructive={true}
        loading={busy}
        onConfirm={() => {
          if (archiveConfirm) finalizeArchive(archiveConfirm.table, true);
        }}
        onCancel={() => setArchiveConfirm(null)}
      />
    </div>
  );
}
