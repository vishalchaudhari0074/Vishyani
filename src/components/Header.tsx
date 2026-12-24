import { darkenHex, getContrastTextColor } from "../utils/themeUtils";

interface Props {
  tableNumber: number;
  tableName?: string | null;
  cafeName: string;
  tagline: string;
  logoUrl?: string | null;
  primaryColor?: string;
  highlightColor?: string;
}

export function Header({
  tableNumber,
  tableName,
  cafeName,
  tagline,
  logoUrl,
  primaryColor = "#132043",
  highlightColor = "#f4b400",
}: Props) {
  const secondaryGradient = darkenHex(primaryColor, 0.22);
  const badgeTextColor = getContrastTextColor(highlightColor);

  return (
    <div
      className="sticky top-0 z-30 px-5 pb-4 pt-[18px] text-white shadow-sm"
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryGradient} 100%)`,
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={cafeName}
              className="h-10 w-10 rounded-xl object-cover border border-white/20 bg-white/10 flex-none"
            />
          )}
          <div className="min-w-0">
            <div className="font-display text-2xl font-bold uppercase tracking-wide truncate">
              {cafeName}
            </div>
            <div className="mt-0.5 text-[11px] tracking-wide text-white/80 truncate">
              {tagline}
            </div>
          </div>
        </div>
        <div
          className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-bold shadow-sm"
          style={{ backgroundColor: highlightColor, color: badgeTextColor }}
        >
          🪑 {tableName || `Table ${tableNumber}`}
        </div>
      </div>
    </div>
  );
}
