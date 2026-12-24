interface Props {
  size?: "sm" | "md" | "lg";
  variant?: "light" | "dark";
  subtitle?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

export function CaforaLogo({ size = "md", variant = "light", subtitle, onClick, ariaLabel = "Go to Vishyani home" }: Props) {
  const iconBoxClass =
    size === "lg"
      ? "h-14 w-14 rounded-2xl"
      : size === "sm"
        ? "h-9 w-9 rounded-xl"
        : "h-11 w-11 rounded-xl";

  const titleClass =
    size === "lg"
      ? "text-3xl sm:text-4xl"
      : size === "sm"
        ? "text-xl"
        : "text-2xl";

  const textColor = variant === "light" ? "text-white" : "text-navy";
  const subColor = variant === "light" ? "text-blue-100/75" : "text-slate-500";

  const content = (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`relative flex flex-none items-center justify-center ${iconBoxClass} bg-gradient-to-br from-[#132043] via-[#1b2b57] to-[#2f5fde] p-2 shadow-lg ring-1 ring-white/20`}
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Steam wisps */}
          <path
            d="M17 11C17 8.5 19.5 7.5 19.5 5"
            stroke="#f4b400"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M24 10C24 7.5 26.5 6.5 26.5 4"
            stroke="#f4b400"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M31 11C31 8.5 33.5 7.5 33.5 5"
            stroke="#f4b400"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Cup body */}
          <path
            d="M11 17H34V27C34 33.0751 29.0751 38 23 38H22C15.9249 38 11 33.0751 11 27V17Z"
            fill="white"
            fillOpacity="0.96"
          />
          {/* Cup handle */}
          <path
            d="M34 19.5H36.5C39.2614 19.5 41.5 21.7386 41.5 24.5C41.5 27.2614 39.2614 29.5 36.5 29.5H33.5"
            stroke="white"
            strokeOpacity="0.95"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Subtle QR Grid Matrix inside cup */}
          <rect x="17" y="22" width="4" height="4" rx="1" fill="#132043" />
          <rect x="24" y="22" width="4" height="4" rx="1" fill="#2f5fde" />
          <rect x="17" y="29" width="4" height="4" rx="1" fill="#2f5fde" />
          <rect x="24" y="29" width="4" height="4" rx="1" fill="#f4b400" />
          {/* Saucer accent */}
          <path
            d="M9 42H37"
            stroke="#f4b400"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="text-left min-w-0">
        <div className="flex items-center gap-2">
          <span className={`font-display font-black uppercase tracking-wider leading-none ${titleClass} ${textColor}`}>
            Vishyani
          </span>
          <span className="rounded-md bg-gold/20 border border-gold/40 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-gold">
            SaaS
          </span>
        </div>
        {subtitle && (
          <div className={`mt-1 text-[11px] font-medium tracking-wide truncate ${subColor}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className="inline-flex items-center rounded-xl text-left focus:outline-none focus:ring-2 focus:ring-gold/70 transition-opacity hover:opacity-90"
      >
        {content}
      </button>
    );
  }

  return content;
}
