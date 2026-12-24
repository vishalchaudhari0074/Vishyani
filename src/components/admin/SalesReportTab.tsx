import { useState, useEffect, useCallback } from "react";
import {
  fetchSalesReportData,
  exportToExcel,
  exportToPDF,
  formatCurrency,
} from "../../services/salesReportService";
import type { DateFilterOptions, SalesReportRow, SalesReportSummary } from "../../types";
import { getTodayDateString } from "../../utils/dateUtils";
import { ConfirmModal } from "../ui/ConfirmModal";

interface Props {
  cafeId: string;
  cafeName: string;
  currencySymbol?: string;
}

export function SalesReportTab({ cafeId, cafeName, currencySymbol = "₹" }: Props) {
  const todayStr = getTodayDateString();

  const [filterMode, setFilterMode] = useState<"today" | "single" | "range">("today");
  const [singleDate, setSingleDate] = useState<string>(todayStr);
  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);

  const [activeFilter, setActiveFilter] = useState<DateFilterOptions>({
    mode: "today",
    singleDate: todayStr,
    fromDate: todayStr,
    toDate: todayStr,
  });

  const [rows, setRows] = useState<SalesReportRow[]>([]);
  const [summary, setSummary] = useState<SalesReportSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [expandedRowSrNo, setExpandedRowSrNo] = useState<number | null>(null);

  const loadReport = useCallback(
    async (opts: DateFilterOptions) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const data = await fetchSalesReportData(cafeId, cafeName, currencySymbol, opts);
        setRows(data.rows);
        setSummary(data.summary);
      } catch (err: any) {
        console.error("Failed to load sales report:", err);
        setErrorMessage(err?.message || "Could not load sales report data.");
      } finally {
        setLoading(false);
      }
    },
    [cafeId, cafeName, currencySymbol]
  );

  useEffect(() => {
    loadReport(activeFilter);
  }, [activeFilter, loadReport]);

  const handleApplyFilter = () => {
    if (filterMode === "range" && toDate < fromDate) {
      setErrorMessage("'To Date' cannot be earlier than 'From Date'.");
      return;
    }
    setActiveFilter({ mode: filterMode, singleDate, fromDate, toDate });
  };

  const handleQuickToday = () => {
    setFilterMode("today");
    setSingleDate(todayStr);
    setFromDate(todayStr);
    setToDate(todayStr);
    setActiveFilter({ mode: "today", singleDate: todayStr, fromDate: todayStr, toDate: todayStr });
  };

  const [pendingEmptyExport, setPendingEmptyExport] = useState<"excel" | "pdf" | null>(null);

  const runExcelExport = async () => {
    if (!summary) return;
    setIsExportingExcel(true);
    try {
      await exportToExcel(rows, summary);
    } catch (err: any) {
      setErrorMessage("Failed to export Excel report: " + (err?.message || "Unknown error"));
    } finally {
      setIsExportingExcel(false);
    }
  };

  const runPdfExport = async () => {
    if (!summary) return;
    setIsExportingPDF(true);
    try {
      await exportToPDF(rows, summary);
    } catch (err: any) {
      setErrorMessage("Failed to export PDF report: " + (err?.message || "Unknown error"));
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleExportExcel = async () => {
    if (!summary) return;
    if (rows.length === 0) {
      setPendingEmptyExport("excel");
      return;
    }
    await runExcelExport();
  };

  const handleExportPDF = async () => {
    if (!summary) return;
    if (rows.length === 0) {
      setPendingEmptyExport("pdf");
      return;
    }
    await runPdfExport();
  };

  return (
    <div className="space-y-6 text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl font-bold text-navy">{cafeName} — Sales Report</h1>
            <span className="rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 border border-emerald-300">
              {summary ? summary.periodLabel : "Loading..."}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            View detailed cafe sales calculations, date-wise order history, and download verified Excel or PDF reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadReport(activeFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <span>🔄</span> Refresh Data
          </button>

          <button
            onClick={handleExportExcel}
            disabled={loading || isExportingExcel || !summary}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-800 transition-all disabled:opacity-50"
          >
            <span>🟩</span> {isExportingExcel ? "Generating Excel..." : "Download Excel Report"}
          </button>

          <button
            onClick={handleExportPDF}
            disabled={loading || isExportingPDF || !summary}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-rose-800 transition-all disabled:opacity-50"
          >
            <span>🟥</span> {isExportingPDF ? "Generating PDF..." : "Download PDF Report"}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-700">📅 Date Filter Mode:</span>
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                onClick={() => {
                  setFilterMode("today");
                  handleQuickToday();
                }}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  filterMode === "today" ? "bg-navy text-white shadow-sm font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Today
              </button>

              <button
                onClick={() => setFilterMode("single")}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  filterMode === "single" ? "bg-navy text-white shadow-sm font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Specific Date
              </button>

              <button
                onClick={() => setFilterMode("range")}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  filterMode === "range" ? "bg-navy text-white shadow-sm font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Date Range
              </button>
            </div>
          </div>

          <button
            onClick={handleQuickToday}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            Reset to Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {filterMode === "single" && (
            <div className="flex items-center gap-2 text-xs font-semibold">
              <label htmlFor="sales-report-single-date" className="text-slate-600">Select Date:</label>
              <input
                id="sales-report-single-date"
                type="date"
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy focus:border-blueink focus:outline-none"
              />
            </div>
          )}

          {filterMode === "range" && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <div className="flex items-center gap-2">
                <label htmlFor="sales-report-from-date" className="text-slate-600">From Date:</label>
                <input
                  id="sales-report-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy focus:border-blueink focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="sales-report-to-date" className="text-slate-600">To Date:</label>
                <input
                  id="sales-report-to-date"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy focus:border-blueink focus:outline-none"
                />
              </div>
            </div>
          )}

          {filterMode !== "today" && (
            <button
              onClick={handleApplyFilter}
              className="rounded-xl bg-blueink px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 transition-all"
            >
              Apply Filter
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <span>⚠️</span> Sales Report Notice
          </div>
          <p className="mt-1">{errorMessage}</p>
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 to-teal-50/50 p-4 shadow-sm">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">Total Net Sales</span>
            <div className="mt-1.5 text-2xl font-black text-emerald-600">
              {formatCurrency(summary.totalSales, currencySymbol)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700/80">
              Excludes {summary.cancelledOrders} cancelled order(s)
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Total Orders</span>
            <div className="mt-1.5 text-2xl font-black text-navy">{summary.totalOrders}</div>
            <div className="mt-1 text-[11px] text-slate-500">
              {summary.eligibleOrders} eligible | {summary.cancelledOrders} cancelled
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Total Items Sold</span>
            <div className="mt-1.5 text-2xl font-black text-indigo-600">{summary.totalItemsSold}</div>
            <div className="mt-1 text-[11px] text-slate-500">Units across eligible orders</div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Average Order Value</span>
            <div className="mt-1.5 text-2xl font-black text-sky-600">
              {formatCurrency(summary.averageOrderValue, currencySymbol)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Highest: {formatCurrency(summary.highestOrderValue, currencySymbol)}
            </div>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-900 px-5 py-3 text-white flex items-center justify-between">
          <h2 className="font-display text-sm font-bold tracking-wide">
            Sales Order Records ({rows.length} Total Orders)
          </h2>
          <span className="text-xs font-normal text-slate-400">One Order = One Row Layout</span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs font-bold text-slate-400">
            Fetching sales report records...
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-xs font-semibold text-slate-400">
            <div className="mx-auto mb-2 text-3xl">📭</div>
            No orders found for the selected date period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-center w-16">Order Sr. No.</th>
                  <th className="px-4 py-3 w-36">Order ID</th>
                  <th className="px-4 py-3">Order Name</th>
                  <th className="px-4 py-3 w-40">Customer Name</th>
                  <th className="px-4 py-3 w-36 text-center">Customer Contact No.</th>
                  <th className="px-4 py-3 w-28 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {rows.map((r) => {
                  const isExpanded = expandedRowSrNo === r.srNo;
                  return (
                    <tr
                      key={`${r.orderId}_${r.srNo}`}
                      onClick={() => setExpandedRowSrNo(isExpanded ? null : r.srNo)}
                      className={`cursor-pointer transition-colors hover:bg-slate-50/90 ${
                        r.status === "Cancelled" ? "bg-rose-50/30 text-slate-400" : ""
                      }`}
                    >
                      <td className="px-4 py-3 text-center font-bold text-slate-500">{r.srNo}</td>
                      <td className="px-4 py-3 font-mono font-bold text-blueink">{r.orderId}</td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        <div className="whitespace-pre-line leading-relaxed">{r.orderName}</div>
                        {isExpanded && r.rawLines.length > 0 && (
                          <div className="mt-2 rounded-lg bg-slate-100 p-2 text-[11px] text-slate-700 space-y-1">
                            {r.rawLines.map((line, idx) => (
                              <div key={idx} className="flex justify-between">
                                <span>{line.quantity} × {line.name}</span>
                                <span className="font-bold">{formatCurrency(line.lineTotal, currencySymbol)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.customerName}</td>
                      <td className="px-4 py-3 text-center font-mono text-slate-600">{r.customerPhone}</td>
                      <td className="px-4 py-3 text-right font-black text-navy text-sm">
                        {formatCurrency(r.totalAmount, currencySymbol)}
                        {r.status === "Cancelled" && (
                          <span className="block text-[10px] font-extrabold text-rose-600 uppercase">Cancelled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ConfirmModal
        open={Boolean(pendingEmptyExport)}
        title="Download Empty Report?"
        message="No orders were found for this period. Do you still want to download an empty report file?"
        confirmLabel="Download"
        onConfirm={async () => {
          const kind = pendingEmptyExport;
          setPendingEmptyExport(null);
          if (kind === "excel") await runExcelExport();
          else if (kind === "pdf") await runPdfExport();
        }}
        onCancel={() => setPendingEmptyExport(null)}
      />
    </div>
  );
}
