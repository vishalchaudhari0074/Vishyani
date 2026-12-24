import { useState, useEffect, useCallback } from "react";
import { TableQRCard } from "../../components/TableQRCard";
import {
  fetchCafeTablesWithQR,
  regenerateTableQR,
  revokeTableQR,
} from "../../services/tableQrService";
import { fetchCafeDetailsAndSettings } from "../../services/cafeSettingsService";
import type { CafeRecord, CafeSettingsRecord, CafeTableWithQR } from "../../types/saas";
import { buildThemeCssVars } from "../../utils/themeUtils";

interface Props {
  cafeId: string;
  canManageQr?: boolean;
  onBackToDashboard: () => void;
}

export function QRCodesPage({ cafeId, canManageQr = true, onBackToDashboard }: Props) {
  const [baseUrl, setBaseUrl] = useState(() => window.location.origin);
  const [selectedTableFilter, setSelectedTableFilter] = useState<number | "all">("all");
  const [tables, setTables] = useState<CafeTableWithQR[]>([]);
  const [cafe, setCafe] = useState<CafeRecord | null>(null);
  const [settings, setSettings] = useState<CafeSettingsRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tblList, details] = await Promise.all([
        fetchCafeTablesWithQR(cafeId),
        fetchCafeDetailsAndSettings(cafeId),
      ]);
      setTables(tblList);
      setCafe(details.cafe);
      setSettings(details.settings);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to load QR codes.");
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeTablesWithQr = tables.filter((t) => t.is_active && t.active_qr);
  const displayedTables =
    selectedTableFilter === "all"
      ? activeTablesWithQr
      : activeTablesWithQr.filter((t) => t.table_number === selectedTableFilter);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadAll = () => {
    const canvases = document.querySelectorAll<HTMLCanvasElement>("[data-qr-card='true'] canvas");
    canvases.forEach((canvas, idx) => {
      setTimeout(() => {
        const cardEl = canvas.closest("[data-table-number]");
        const tblNo = cardEl?.getAttribute("data-table-number") || String(idx + 1);
        const link = document.createElement("a");
        link.download = `${cafe?.public_code || "cafe"}-table-${tblNo}-qr.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      }, idx * 120);
    });
  };

  const handleRegenerate = async (tableId: string, tableNumber: number) => {
    setBusyId(tableId);
    setFeedback(null);
    const res = await regenerateTableQR(tableId, cafeId);
    setBusyId(null);
    if (!res.success) {
      setFeedback(res.error || "Could not regenerate QR code.");
    } else {
      setFeedback(`Table ${tableNumber} QR regenerated (v${res.version}). Old QR token is now revoked.`);
      await loadData();
    }
  };

  const handleRevoke = async (qrId: string, tableNumber: number) => {
    setBusyId(qrId);
    setFeedback(null);
    const res = await revokeTableQR(qrId, cafeId);
    setBusyId(null);
    if (!res.success) {
      setFeedback(res.error || "Could not revoke QR code.");
    } else {
      setFeedback(`QR code for Table ${tableNumber} revoked. Customers scanning it can no longer order.`);
      await loadData();
    }
  };

  const themeStyle = buildThemeCssVars({
    primaryColor: settings?.primary_color,
    accentColor: settings?.accent_color,
    highlightColor: settings?.highlight_color,
    paperColor: (settings?.qr_card_config as { paper_color?: string } | undefined)?.paper_color,
  });

  return (
    <div className="min-h-screen bg-paper text-slate-800" style={themeStyle}>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3.5 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToDashboard}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-600 hover:bg-slate-200"
            >
              ←
            </button>
            <div>
              <h1 className="font-display text-lg font-bold text-navy">
                {cafe?.name || "Cafe"} — Dynamic QR Code Manager
              </h1>
              <p className="text-xs text-slate-500">
                {activeTablesWithQr.length} active table QR code(s) with cryptographic tokens
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadAll}
              disabled={displayedTables.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              📥 Download All PNGs
            </button>
            <button
              onClick={handlePrint}
              disabled={displayedTables.length === 0}
              className="flex items-center gap-2 rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
            >
              <span>🖨️</span>
              <span>Print A4 QR Sheets</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 md:p-6">
        {feedback && (
          <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blueink print:hidden">
            {feedback}
          </div>
        )}

        <div className="mb-6 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="qr-base-url" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">
                Website Deployment URL
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="qr-base-url"
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://your-cafe-saas.vercel.app"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono focus:border-blueink focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                <button
                  onClick={() => setBaseUrl(window.location.origin)}
                  className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Reset
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                QR URL pattern:{" "}
                <code className="font-mono text-blueink">
                  {baseUrl.replace(/\/$/, "")}/menu/{cafe?.public_code || "cafe-code"}/&#123;table-token&#125;
                </code>
              </p>
            </div>

            <div>
              <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">
                Filter Table Cards
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedTableFilter("all")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selectedTableFilter === "all"
                      ? "bg-blueink text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  All ({activeTablesWithQr.length})
                </button>
                {activeTablesWithQr.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTableFilter(t.table_number)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      selectedTableFilter === t.table_number
                        ? "bg-blueink text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    T{t.table_number}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm font-semibold text-slate-400">
            Loading dynamic table QR codes...
          </div>
        ) : displayedTables.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
            No active table QR codes found. Create tables or regenerate revoked QR codes from the Tables tab.
          </div>
        ) : (
          <div className="grid grid-cols-1 justify-items-center gap-8 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-x-1 print:gap-y-2 print:p-0 print:w-full">
            {displayedTables.map((t, index) => (
              <TableQRCard
                key={t.id}
                tableNumber={t.table_number}
                tableName={t.table_name}
                cafeName={cafe?.name || "Cafe"}
                cafePublicCode={cafe?.public_code || "cafe"}
                qrToken={t.active_qr!.qr_token}
                qrVersion={t.active_qr!.version}
                baseUrl={baseUrl}
                tagline={settings?.tagline}
                headline={settings?.qr_headline}
                subheadline={settings?.qr_subheadline}
                footerText={settings?.qr_footer_text}
                primaryColor={settings?.primary_color}
                accentColor={settings?.accent_color}
                logoUrl={cafe?.logo_url}
                pageBreakBefore={index > 0 && index % 9 === 0}
                isBusy={busyId === t.id || busyId === t.active_qr?.id}
                onRegenerate={canManageQr ? () => handleRegenerate(t.id, t.table_number) : undefined}
                onRevoke={
                  canManageQr && t.active_qr
                    ? () => handleRevoke(t.active_qr!.id, t.table_number)
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
