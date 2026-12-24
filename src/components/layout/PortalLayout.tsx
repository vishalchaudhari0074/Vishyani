import { useEffect, useState, type ReactNode } from "react";
import { buildThemeCssVars, type BrandTheme } from "../../utils/themeUtils";

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  badge?: number | string;
}

interface Props {
  title: string;
  subtitle?: string;
  roleLabel: string;
  userEmail: string;
  logoUrl?: string | null;
  theme?: BrandTheme | null;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onLogout: () => void;
  headerActions?: ReactNode;
  children: ReactNode;
}

export function PortalLayout({
  title,
  subtitle,
  roleLabel,
  userEmail,
  logoUrl,
  theme,
  navItems,
  activeTab,
  onSelectTab,
  onLogout,
  headerActions,
  children,
}: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const themeStyle = theme ? buildThemeCssVars(theme) : undefined;

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy text-white">
      <div className="border-b border-white/10 px-5 py-5">
        <div className="inline-block rounded-md bg-gold/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-gold border border-gold/30">
          {roleLabel}
        </div>
        <div className="mt-2 flex items-center gap-2.5 min-w-0">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={title}
              className="h-8 w-8 rounded-lg object-cover border border-white/20 bg-white/10 flex-none"
            />
          )}
          <h1 className="font-display text-xl font-bold tracking-wide text-white truncate">
            {title}
          </h1>
        </div>
        {subtitle && <p className="text-[11px] text-slate-300 truncate">{subtitle}</p>}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition-all ${
                active
                  ? "bg-blueink text-white shadow-md"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span className="text-base">{item.icon}</span>
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && Number(item.badge) > 0 && (
                <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-black text-navy">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2.5">
        <div className="truncate text-[11px] text-slate-300">{userEmail}</div>
        <button
          onClick={onLogout}
          className="w-full rounded-xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white hover:bg-white/20 transition-colors"
        >
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-paper text-slate-800 flex flex-col md:flex-row" style={themeStyle}>
      {/* Desktop Sidebar */}
      <aside className="hidden md:block md:w-64 md:flex-none md:sticky md:top-0 md:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open menu"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-lg md:hidden"
              >
                ☰
              </button>
              <div className="min-w-0">
                <div className="font-display text-base font-bold text-navy truncate">
                  {navItems.find((n) => n.id === activeTab)?.label || title}
                </div>
                <div className="text-[11px] text-slate-400 truncate md:hidden">{title}</div>
              </div>
            </div>
            {headerActions && <div className="flex items-center gap-2">{headerActions}</div>}
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl p-4 md:p-6 min-w-0">{children}</main>

        <footer className="border-t border-slate-200/80 bg-white/70 px-4 py-3 text-center text-[11px] text-slate-400">
          © {new Date().getFullYear()} Vishyani Hospitality SaaS · Powered by Multi-Tenant QR Ordering
        </footer>
      </div>
    </div>
  );
}
