import { supabase, isSupabaseConfigured } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import { chunkIds, mapDbOrderToOrderDetails } from "./orderService";
import type {
  OrderDetails,
  DateFilterOptions,
  SalesReportRow,
  SalesReportSummary,
} from "../types";
import { getTodayDateString, formatFriendlyDate } from "../utils/dateUtils";

/**
 * Sanitizes input text to prevent CSV/Excel Formula Injection attacks.
 */
export function sanitizeFormulaInput(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function formatPhoneNumber(phone: string): string {
  if (!phone) return "N/A";
  return sanitizeFormulaInput(phone.trim());
}

export function formatOrderItemsString(lines: OrderDetails["lines"]): string {
  if (!lines || lines.length === 0) {
    return "[No Item Details Recorded]";
  }
  return lines.map((l) => `• ${l.item?.name || "Item"} × ${l.quantity}`).join("\n");
}

function getTimestampBounds(startIso: string, endIso: string) {
  const startDate = new Date(`${startIso}T00:00:00`);
  const endDate = new Date(`${endIso}T00:00:00`);
  endDate.setDate(endDate.getDate() + 1);

  return {
    startTs: startDate.toISOString(),
    endTs: endDate.toISOString(),
  };
}

export interface SpringSalesReportResponse {
  summary: {
    currencySymbol: string;
    timezone: string;
    fromDate: string;
    toDate: string;
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    grossSales: number;
    averageOrderValue: number;
  };
  dailyBreakdown: { date: string; orders: number; revenue: number }[];
  topItems: { itemName: string; quantity: number; revenue: number }[];
}

export async function fetchSpringSalesSummary(
  cafeId: string,
  fromDate?: string,
  toDate?: string
): Promise<SpringSalesReportResponse | null> {
  if (!isSpringBackendEnabled) return null;
  const params = new URLSearchParams();
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await apiRequest<SpringSalesReportResponse>(`/cafes/${cafeId}/reports/sales${qs}`);
  if (!res.ok || !res.data) throw new Error(res.error || "Failed to load sales report summary.");
  return res.data;
}

export async function fetchSalesReportData(
  cafeId: string,
  cafeName: string,
  currencySymbol: string,
  filter: DateFilterOptions
): Promise<{ rows: SalesReportRow[]; summary: SalesReportSummary }> {
  let startDateStr = getTodayDateString();
  let endDateStr = getTodayDateString();

  if (filter.mode === "single" && filter.singleDate) {
    startDateStr = filter.singleDate;
    endDateStr = filter.singleDate;
  } else if (filter.mode === "range") {
    startDateStr = filter.fromDate || getTodayDateString();
    endDateStr = filter.toDate || getTodayDateString();
    if (endDateStr < startDateStr) {
      const tmp = startDateStr;
      startDateStr = endDateStr;
      endDateStr = tmp;
    }
  }

  const periodLabel =
    startDateStr === endDateStr
      ? formatFriendlyDate(startDateStr)
      : `${formatFriendlyDate(startDateStr)} to ${formatFriendlyDate(endDateStr)}`;

  let ordersList: OrderDetails[] = [];

  if (isSupabaseConfigured && supabase && cafeId) {
    const { startTs, endTs } = getTimestampBounds(startDateStr, endDateStr);

    const { data: dbOrders, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("cafe_id", cafeId)
      .gte("created_at", startTs)
      .lt("created_at", endTs)
      .order("created_at", { ascending: true });

    if (orderErr) {
      throw new Error(orderErr.message || "Failed to fetch sales report orders.");
    }

    if (dbOrders && dbOrders.length > 0) {
      const orderRowIds = dbOrders.map((o: any) => o.id);
      const itemsByOrderId = new Map<string, any[]>();
      for (const idChunk of chunkIds(orderRowIds)) {
        const { data: dbItems, error: itemsErr } = await supabase
          .from("order_items")
          .select("*")
          .eq("cafe_id", cafeId)
          .in("order_id", idChunk);

        if (itemsErr) {
          throw new Error(itemsErr.message || "Failed to fetch sales report items.");
        }

        for (const item of dbItems || []) {
          const list = itemsByOrderId.get(item.order_id) || [];
          list.push(item);
          itemsByOrderId.set(item.order_id, list);
        }
      }

      ordersList = dbOrders.map((o: any) =>
        mapDbOrderToOrderDetails(o, itemsByOrderId.get(o.id) || [])
      );
    }
  }

  ordersList.sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeA - timeB;
  });

  const rows: SalesReportRow[] = ordersList.map((order, index) => ({
    srNo: index + 1,
    orderId: order.orderId,
    orderName: formatOrderItemsString(order.lines),
    customerName: order.customer.name || "Walk-in Customer",
    customerPhone: order.customer.phone || "N/A",
    totalAmount: Number(order.totalAmount || 0),
    status: order.status || "New",
    tableNumber: Number(order.tableNumber || 0),
    orderTime: order.orderTime || "",
    createdAt: order.createdAt,
    rawLines: order.lines.map((l) => ({
      name: l.item.name,
      quantity: l.quantity,
      unitPrice: l.item.price,
      lineTotal: l.lineTotal,
    })),
  }));

  const totalOrders = rows.length;
  const eligibleRows = rows.filter((r) => r.status !== "Cancelled");
  const cancelledRows = rows.filter((r) => r.status === "Cancelled");
  const completedRows = rows.filter((r) => r.status === "Completed");
  const pendingRows = rows.filter((r) => r.status !== "Completed" && r.status !== "Cancelled");

  const grossSales = rows.reduce((sum, r) => sum + r.totalAmount, 0);
  const totalSales = eligibleRows.reduce((sum, r) => sum + r.totalAmount, 0);
  const totalItemsSold = eligibleRows.reduce(
    (sum, r) => sum + r.rawLines.reduce((s, l) => s + l.quantity, 0),
    0
  );

  const eligibleOrders = eligibleRows.length;
  const averageOrderValue = eligibleOrders > 0 ? totalSales / eligibleOrders : 0;
  const highestOrderValue = eligibleRows.reduce(
    (max, r) => (r.totalAmount > max ? r.totalAmount : max),
    0
  );

  const summary: SalesReportSummary = {
    reportTitle: `${cafeName} — Daily Sales Report`,
    cafeName,
    currencySymbol,
    periodLabel,
    totalOrders,
    eligibleOrders,
    completedOrders: completedRows.length,
    pendingOrders: pendingRows.length,
    cancelledOrders: cancelledRows.length,
    totalItemsSold,
    grossSales,
    totalSales,
    averageOrderValue,
    highestOrderValue,
    generatedAt: new Date().toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }),
  };

  return { rows, summary };
}

export function formatCurrency(amount: number, currencySymbol = "₹"): string {
  return `${currencySymbol}${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPdfCurrency(amount: number, currencySymbol = "₹"): string {
  const safePrefix = currencySymbol === "₹" ? "Rs." : currencySymbol;
  return `${safePrefix} ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function exportToExcel(rows: SalesReportRow[], summary: SalesReportSummary): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const cafeName = summary.cafeName || "Cafe";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = cafeName;
  workbook.lastModifiedBy = cafeName;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Sales Report", {
    pageSetup: { paperSize: 9, orientation: "landscape" },
  });

  sheet.getColumn(1).width = 16;
  sheet.getColumn(2).width = 24;
  sheet.getColumn(3).width = 52;
  sheet.getColumn(4).width = 26;
  sheet.getColumn(5).width = 28;
  sheet.getColumn(6).width = 20;

  sheet.mergeCells("A1:F1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = `${cafeName.toUpperCase()} — DAILY SALES REPORT`;
  titleCell.font = { name: "Arial", size: 16, bold: true, color: { argb: "FF1E293B" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };

  sheet.mergeCells("A2:F2");
  const subCell = sheet.getCell("A2");
  subCell.value = `Report Period: ${summary.periodLabel}  |  Generated On: ${summary.generatedAt}`;
  subCell.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF64748B" } };
  subCell.alignment = { horizontal: "center", vertical: "middle" };

  sheet.addRow([]);

  const headers = ["Order Sr. No.", "Order ID", "Order Name", "Customer Name", "Customer Contact No.", "Total"];
  const headerRow = sheet.addRow(headers);
  headerRow.height = 28;

  headerRow.eachCell((cell) => {
    cell.font = { name: "Arial", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "medium", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FF334155" } },
      right: { style: "thin", color: { argb: "FF334155" } },
    };
  });

  rows.forEach((r) => {
    const sanitizedOrderItems = sanitizeFormulaInput(r.orderName);
    const itemCount = Math.max(1, sanitizedOrderItems.split("\n").length);

    const dataRow = sheet.addRow([
      r.srNo,
      sanitizeFormulaInput(r.orderId),
      sanitizedOrderItems,
      sanitizeFormulaInput(r.customerName),
      formatPhoneNumber(r.customerPhone),
      r.totalAmount,
    ]);

    dataRow.height = Math.max(26, itemCount * 18 + 8);
    dataRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    dataRow.getCell(1).font = { name: "Arial", size: 10 };
    dataRow.getCell(2).alignment = { horizontal: "center", vertical: "middle" };
    dataRow.getCell(2).font = { name: "Arial", size: 10, bold: true };
    dataRow.getCell(3).alignment = { horizontal: "left", vertical: "middle", wrapText: true };
    dataRow.getCell(3).font = { name: "Arial", size: 10 };
    dataRow.getCell(4).alignment = { horizontal: "left", vertical: "middle" };
    dataRow.getCell(4).font = { name: "Arial", size: 10 };
    dataRow.getCell(5).alignment = { horizontal: "center", vertical: "middle" };
    dataRow.getCell(5).font = { name: "Arial", size: 10 };
    dataRow.getCell(6).alignment = { horizontal: "right", vertical: "middle" };
    const safeCurrency = (summary.currencySymbol || "₹").replace(/"/g, "");
    dataRow.getCell(6).numFmt = `"${safeCurrency}"#,##0.00`;
    dataRow.getCell(6).font = { name: "Arial", size: 10, bold: true };

    dataRow.eachCell((cell) => {
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  if (rows.length === 0) {
    const emptyRow = sheet.addRow(["-", "-", "No orders found for the selected date period.", "-", "-", 0]);
    sheet.mergeCells(`C${emptyRow.number}:E${emptyRow.number}`);
    emptyRow.getCell(3).alignment = { horizontal: "center", vertical: "middle" };
    emptyRow.getCell(3).font = { name: "Arial", size: 10, italic: true, color: { argb: "FF94A3B8" } };
  }

  sheet.addRow([]);

  const summaryRow = sheet.addRow(["SALES REPORT SUMMARY"]);
  summaryRow.height = 24;
  sheet.mergeCells(`A${summaryRow.number}:F${summaryRow.number}`);
  const sumTitle = sheet.getCell(`A${summaryRow.number}`);
  sumTitle.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF1E293B" } };
  sumTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };

  const addSummaryRow = (label: string, val: string | number, isCurrency = false, isBold = false) => {
    const r = sheet.addRow(["", label, "", "", "", val]);
    r.height = 22;
    sheet.mergeCells(`B${r.number}:E${r.number}`);
    r.getCell(2).font = { name: "Arial", size: 10, bold: isBold };
    r.getCell(2).alignment = { horizontal: "left", vertical: "middle" };
    r.getCell(6).font = { name: "Arial", size: 10, bold: isBold };
    r.getCell(6).alignment = { horizontal: "right", vertical: "middle" };
    if (isCurrency && typeof val === "number") {
      const safeCurrency = (summary.currencySymbol || "₹").replace(/"/g, "");
      r.getCell(6).numFmt = `"${safeCurrency}"#,##0.00`;
    }
  };

  addSummaryRow("Report Period", summary.periodLabel);
  addSummaryRow("Total Orders Recorded", summary.totalOrders);
  addSummaryRow("Eligible Sales Orders", summary.eligibleOrders);
  addSummaryRow("Completed Orders", summary.completedOrders);
  addSummaryRow("Cancelled Orders (Excluded from Net Sales)", summary.cancelledOrders);
  addSummaryRow("Total Food Items Sold", summary.totalItemsSold);
  addSummaryRow("Gross Order Value", summary.grossSales, true);
  addSummaryRow("Average Order Value (AOV)", summary.averageOrderValue, true);
  addSummaryRow("TOTAL NET SALES", summary.totalSales, true, true);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  const safeCafe = cafeName.replace(/[^A-Za-z0-9]+/g, "_");
  const dateNameStr = summary.periodLabel.replace(/[\s,]+/g, "_");
  link.href = URL.createObjectURL(blob);
  link.download = `${safeCafe}_Sales_Report_${dateNameStr}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

export async function exportToPDF(rows: SalesReportRow[], summary: SalesReportSummary): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const cafeName = summary.cafeName || "Cafe";
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(`${cafeName.toUpperCase()} — DAILY SALES REPORT`, pageWidth / 2, 16, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Period: ${summary.periodLabel}   |   Generated: ${summary.generatedAt}`, pageWidth / 2, 22, { align: "center" });

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.line(14, 25, pageWidth - 14, 25);

  const tableHeaders = [["Sr. No.", "Order ID", "Order Name", "Customer Name", "Customer Phone", "Total"]];
  const pdfSymbol = summary.currencySymbol || "₹";
  const tableData = rows.map((r) => [
    r.srNo.toString(),
    r.orderId,
    r.orderName,
    r.customerName,
    r.customerPhone,
    formatPdfCurrency(r.totalAmount, pdfSymbol),
  ]);

  if (tableData.length === 0) {
    tableData.push(["-", "-", "No orders found for the selected date period.", "-", "-", formatPdfCurrency(0, pdfSymbol)]);
  }

  autoTable(doc, {
    startY: 28,
    head: tableHeaders,
    body: tableData,
    theme: "striped",
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
      fontSize: 9.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      valign: "middle",
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 16 },
      1: { halign: "center", fontStyle: "bold", cellWidth: 34 },
      2: { halign: "left", cellWidth: "auto" },
      3: { halign: "left", cellWidth: 38 },
      4: { halign: "center", cellWidth: 32 },
      5: { halign: "right", fontStyle: "bold", cellWidth: 30 },
    },
    styles: { overflow: "linebreak", cellPadding: 3 },
    didDrawPage: () => {
      const str = `Page ${doc.getNumberOfPages()}`;
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(str, pageWidth - 14, pageHeight - 8, { align: "right" });
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 100;
  let summaryTop = finalY + 8;
  if (finalY + 45 > pageHeight) {
    doc.addPage();
    summaryTop = 18;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, summaryTop, pageWidth - 28, 38, 3, 3, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("SALES REPORT SUMMARY", 18, summaryTop + 7);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  doc.text(`Total Orders: ${summary.totalOrders}`, 18, summaryTop + 15);
  doc.text(`Eligible Orders: ${summary.eligibleOrders}`, 18, summaryTop + 22);
  doc.text(`Cancelled Orders: ${summary.cancelledOrders}`, 18, summaryTop + 29);

  doc.text(`Completed Orders: ${summary.completedOrders}`, 90, summaryTop + 15);
  doc.text(`Pending Orders: ${summary.pendingOrders}`, 90, summaryTop + 22);
  doc.text(`Total Items Sold: ${summary.totalItemsSold}`, 90, summaryTop + 29);

  doc.text(`Gross Order Value: ${formatPdfCurrency(summary.grossSales, pdfSymbol)}`, 180, summaryTop + 15);
  doc.text(`Average Order Value: ${formatPdfCurrency(summary.averageOrderValue, pdfSymbol)}`, 180, summaryTop + 22);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(16, 185, 129);
  doc.text(`TOTAL NET SALES: ${formatPdfCurrency(summary.totalSales, pdfSymbol)}`, 180, summaryTop + 30);

  const safeCafe = cafeName.replace(/[^A-Za-z0-9]+/g, "_");
  const dateNameStr = summary.periodLabel.replace(/[\s,]+/g, "_");
  doc.save(`${safeCafe}_Sales_Report_${dateNameStr}.pdf`);
}
