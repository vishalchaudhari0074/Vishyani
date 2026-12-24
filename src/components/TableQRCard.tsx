import { useRef } from "react";
import { QRCodeSVG, QRCodeCanvas } from "qrcode.react";

interface Props {
  tableNumber: number;
  tableName?: string;
  cafeName: string;
  cafePublicCode: string;
  qrToken: string;
  qrVersion?: number;
  baseUrl: string;
  tagline?: string;
  headline?: string;
  subheadline?: string;
  footerText?: string;
  primaryColor?: string;
  accentColor?: string;
  logoUrl?: string | null;
  pageBreakBefore?: boolean;
  onRegenerate?: () => void;
  onRevoke?: () => void;
  isBusy?: boolean;
}

export function TableQRCard({
  tableNumber,
  tableName,
  cafeName,
  cafePublicCode,
  qrToken,
  qrVersion = 1,
  baseUrl,
  tagline = "Scan · Order · Enjoy",
  headline = "ORDER FROM YOUR TABLE",
  subheadline = "GOOD FOOD · GREAT VIBES",
  footerText = "Scan to Order",
  primaryColor = "#132043",
  accentColor = "#2f5fde",
  logoUrl,
  pageBreakBefore = false,
  onRegenerate,
  onRevoke,
  isBusy = false,
}: Props) {
  const canvasRef = useRef<HTMLDivElement>(null);

  const tablePillText = tableName
    ? `${tableName.toUpperCase()} (#${String(tableNumber).padStart(2, "0")})`
    : `TABLE ${String(tableNumber).padStart(2, "0")}`;

  const cleanBase = baseUrl.replace(/\/$/, "");
  const targetUrl = `${cleanBase}/menu/${encodeURIComponent(cafePublicCode)}/${encodeURIComponent(qrToken)}`;

  const cleanFooterText =
    !footerText || footerText.trim() === "Scan to Order on WhatsApp"
      ? "Scan to Order"
      : footerText.trim();

  const handleDownloadPNG = () => {
    const canvas = canvasRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${cafePublicCode}-table-${tableNumber}-v${qrVersion}-qr.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div
      data-qr-card="true"
      data-table-number={tableNumber}
      className={`flex flex-col items-center w-full ${pageBreakBefore ? "print:break-before-page" : ""}`}
    >
      <div
        className="qr-card relative flex w-full max-w-[340px] flex-col items-center overflow-hidden rounded-3xl border-2 border-blue-900/10 bg-white p-6 shadow-xl print:m-0 print:w-full print:max-w-[205px] print:break-inside-avoid print:shadow-none print:border print:p-2 print:rounded-2xl"
        style={{ borderColor: `${primaryColor}25` }}
      >
        <div
          className="absolute top-0 left-0 h-14 w-14 rounded-br-full print:hidden"
          style={{ backgroundColor: `${accentColor}1A` }}
        />
        <div
          className="absolute bottom-0 right-0 h-16 w-16 rounded-tl-full print:hidden"
          style={{ backgroundColor: `${primaryColor}1A` }}
        />

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="flex items-center gap-1.5">
            {logoUrl && (
              <img src={logoUrl} alt={cafeName} className="h-6 w-6 rounded-md object-cover print:h-4 print:w-4" />
            )}
            <span
              className="font-display text-2xl font-black tracking-tight print:text-xs"
              style={{ color: primaryColor }}
            >
              {cafeName}
            </span>
          </div>
          <p
            className="text-[10px] font-bold tracking-widest uppercase print:text-[7px] print:tracking-tight"
            style={{ color: accentColor }}
          >
            {subheadline}
          </p>
        </div>

        <div className="mt-4 text-center print:mt-1">
          <h2
            className="font-display text-xl font-black uppercase tracking-wide print:text-[11px] print:leading-tight"
            style={{ color: primaryColor }}
          >
            {headline}
          </h2>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 print:text-[7.5px] print:mt-0">
            {tagline}
          </p>
        </div>

        <div
          className="relative my-5 flex items-center justify-center rounded-2xl border-4 bg-white p-4 shadow-inner print:my-1 print:p-1.5 print:border-2 print:rounded-xl"
          style={{ borderColor: `${accentColor}26` }}
        >
          <QRCodeSVG
            value={targetUrl}
            size={160}
            level="H"
            includeMargin={false}
            fgColor={primaryColor}
          />

          <div ref={canvasRef} className="hidden">
            <QRCodeCanvas
              value={targetUrl}
              size={512}
              level="H"
              includeMargin={true}
              fgColor={primaryColor}
            />
          </div>

          <span className="absolute -left-7 top-1/2 -translate-y-1/2 -rotate-90 text-[9px] font-bold uppercase tracking-wider text-slate-400 print:hidden">
            Scan Here ↙
          </span>
          <span className="absolute -right-7 top-1/2 -translate-y-1/2 rotate-90 text-[9px] font-bold uppercase tracking-wider text-slate-400 print:hidden">
            Good Food Awaits ↘
          </span>
        </div>

        <div
          className="w-full rounded-xl px-3 py-2.5 text-center text-white shadow-md print:py-1 print:px-1 print:rounded-lg"
          style={{ backgroundColor: primaryColor }}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold print:text-[7.5px]">
            <span className="text-emerald-400">📱</span>
            <span>{cleanFooterText}</span>
          </div>
        </div>

        <div
          className="mt-4 inline-flex items-center justify-center rounded-full px-5 py-1.5 text-xs font-black tracking-wider text-white shadow-sm print:mt-1 print:px-2.5 print:py-0.5 print:text-[10px]"
          style={{ backgroundColor: accentColor }}
        >
          {tablePillText}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 print:hidden">
        <button
          type="button"
          onClick={handleDownloadPNG}
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          📥 PNG
        </button>
        <a
          href={targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blueink hover:bg-blue-100"
        >
          🔗 Preview
        </a>
        {onRegenerate && (
          <button
            type="button"
            disabled={isBusy}
            onClick={onRegenerate}
            className="flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            🔄 Regenerate (v{qrVersion})
          </button>
        )}
        {onRevoke && (
          <button
            type="button"
            disabled={isBusy}
            onClick={onRevoke}
            className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            🚫 Revoke
          </button>
        )}
      </div>
    </div>
  );
}
