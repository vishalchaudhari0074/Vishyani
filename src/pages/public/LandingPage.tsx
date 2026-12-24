import { useEffect, useState } from "react";
import { CaforaLogo } from "../../components/brand/CaforaLogo";
import { SeoHead } from "../../components/seo/SeoHead";
import { ShinyText } from "../../components/ui/ShinyText";
import { SpotlightCard } from "../../components/ui/SpotlightCard";

interface Props {
  onSignIn: () => void;
  onNavigate?: (path: string) => void;
}

const FEATURES = [
  {
    icon: "📱",
    title: "Dynamic Table QR Ordering",
    description:
      "Generate, customize, print, regenerate, and revoke token-secured table QR codes. Guests scan and order immediately with no app install.",
  },
  {
    icon: "👨‍🍳",
    title: "Live Kitchen Operations",
    description:
      "Real-time order alerts, audio chimes, and guided status transitions from New to Accepted, Preparing, Ready, and Completed.",
  },
  {
    icon: "🏢",
    title: "3-Tier Multi-Tenant Control",
    description:
      "Strict data isolation across Master Admin, Franchise Admin, and Cafe Admin / Staff workspaces with granular permission toggles.",
  },
  {
    icon: "🎁",
    title: "Loyalty & Stamp Rewards",
    description:
      "Configure multi-visit stamp campaigns, verify customer engagement requests, and redeem rewards right inside the cafe portal.",
  },
  {
    icon: "📊",
    title: "Sales Reports & Exports",
    description:
      "Timezone- and currency-aware daily and range revenue reporting with one-click Excel and PDF downloads.",
  },
  {
    icon: "🎨",
    title: "Branding & Welcome Screens",
    description:
      "Inherit franchise themes across outlets or customize per-cafe colors, logos, QR card layouts, and animated guest welcome screens.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Set Up Your Franchise & Cafes",
    description:
      "Create franchise plans, toggle feature modules, invite cafe admins, and apply consistent brand themes across locations.",
  },
  {
    step: "02",
    title: "Publish Menus & Table QRs",
    description:
      "Organize categories and veg/non-veg items, configure tables, and print branded table QR cards ready for dine-in service.",
  },
  {
    step: "03",
    title: "Accept Orders & Track Growth",
    description:
      "Receive instant kitchen orders, notify guests when dishes are ready, verify loyalty stamps, and export revenue reports.",
  },
];

const TIERS = [
  {
    badge: "Level 1",
    title: "Master Admin",
    accent: "border-gold/50 bg-amber-50/40",
    points: [
      "Create & govern franchises and plan models",
      "Toggle global feature modules & limits",
      "Manage platform welcome screen policies",
      "Review non-PII analytics & activity logs",
    ],
  },
  {
    badge: "Level 2",
    title: "Franchise Admin",
    accent: "border-blue-200 bg-blue-50/40",
    points: [
      "Launch and manage cafes within plan limits",
      "Cascade franchise branding & themes to outlets",
      "Provision Cafe Admins safely per branch",
      "Monitor daily sales & top items across cafes",
    ],
  },
  {
    badge: "Level 3",
    title: "Cafe Admin & Staff",
    accent: "border-emerald-200 bg-emerald-50/40",
    points: [
      "Manage menu items, availability, and tables",
      "Run live kitchen workflows & QR code lifecycle",
      "Control granular staff permissions by module",
      "Verify loyalty claims & export sales reports",
    ],
  },
];

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#tiers", label: "Platform Tiers" },
  { href: "#contact", label: "Contact" },
];

export function LandingPage({ onSignIn }: Props) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const scrollToTop = () => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-paper text-slate-900 flex flex-col">
      <SeoHead
        title="Vishyani — Smart QR Ordering & Multi-Franchise Cafe SaaS"
        description="Vishyani is a multi-franchise, multi-cafe QR ordering SaaS platform with live kitchen operations, loyalty rewards, custom branding, and real-time analytics."
        robots="index, follow"
        canonicalPath="/"
      />

      {/* Sticky Responsive Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b132b]/95 text-white backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <CaforaLogo size="sm" variant="light" onClick={scrollToTop} ariaLabel="Vishyani home" />

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-xs font-semibold text-blue-100/85 hover:text-gold transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-xl bg-gold px-4 py-2 text-xs font-black text-navy shadow-sm hover:opacity-95 transition-opacity"
            >
              Sign In
            </button>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-base text-white md:hidden"
            >
              {mobileMenuOpen ? "×" : "☰"}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <nav
            id="landing-mobile-nav"
            aria-label="Mobile navigation"
            className="border-t border-white/10 bg-[#091124] px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold text-blue-100 hover:bg-white/10 hover:text-gold"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#091124] via-[#132043] to-[#1b2b57] text-white">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-24 right-0 h-80 w-80 rounded-full bg-blueink/25 blur-3xl" />
            <div className="absolute -bottom-24 left-10 h-72 w-72 rounded-full bg-gold/15 blur-3xl" />
          </div>

          <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:px-8">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-gold/35 bg-gold/10 px-3.5 py-1 text-[11px] font-bold tracking-wide text-gold">
                <span className="h-2 w-2 rounded-full bg-gold" />
                <ShinyText speedSeconds={4.5}>
                  Multi-Franchise Hospitality Operating System
                </ShinyText>
              </div>

              <h1 className="font-display text-4xl font-bold uppercase tracking-tight leading-[1.08] sm:text-5xl lg:text-6xl">
                Smart QR Ordering for{" "}
                <span className="text-gold">Modern Cafes &amp; Franchises</span>
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-blue-100/85 sm:text-base">
                Vishyani unites table-side QR ordering, live kitchen workflows, loyalty stamp
                campaigns, custom cafe branding, and multi-tier governance in one secure platform.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gold px-6 py-3 text-sm font-black text-navy shadow-lg hover:opacity-95 transition-transform active:scale-[0.98]"
                >
                  Open Staff &amp; Admin Portal →
                </button>
                <a
                  href="#features"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-bold text-white hover:bg-white/15 transition-colors"
                >
                  Explore Features
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <SpotlightCard
                theme="dark"
                className="rounded-3xl border border-white/15 bg-white/[0.07] p-5 shadow-2xl backdrop-blur-lg"
              >
                <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <div className="text-xs font-bold text-white">Live Service Workflow</div>
                    <div className="text-[11px] text-blue-200/75">From scan to pickup alert</div>
                  </div>
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    Real-Time Sync
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
                    <span className="font-semibold">1. Guest scans Table QR</span>
                    <span className="rounded-md bg-gold/20 px-2 py-0.5 text-[10px] font-bold text-gold">
                      Menu Live
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
                    <span className="font-semibold">2. Kitchen receives order alert</span>
                    <span className="rounded-md bg-blueink/50 px-2 py-0.5 text-[10px] font-bold text-blue-100">
                      Preparing
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
                    <span className="font-semibold">3. Guest tracks status &amp; stamps</span>
                    <span className="rounded-md bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                      Ready
                    </span>
                  </div>
                </div>
                </div>
              </SpotlightCard>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-widest text-blueink">
              Platform Capabilities
            </div>
            <h2 className="font-display text-3xl font-bold uppercase text-navy sm:text-4xl">
              Everything Required to Run Connected Cafes
            </h2>
            <p className="text-sm text-slate-600">
              Built for single outlets expanding into multi-city franchise networks without losing
              brand consistency or operational security.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => (
              <SpotlightCard
                key={feat.title}
                theme="light"
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
              >
                <article className="h-full">
                  <div
                    aria-hidden="true"
                    className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-xl"
                  >
                    {feat.icon}
                  </div>
                  <h3 className="font-display text-lg font-bold text-navy">{feat.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{feat.description}</p>
                </article>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto max-w-2xl text-center space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-widest text-blueink">
                Simple Rollout
              </div>
              <h2 className="font-display text-3xl font-bold uppercase text-navy sm:text-4xl">
                How Vishyani Works
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200/80 bg-paper p-6 space-y-3"
                >
                  <span className="inline-block rounded-lg bg-navy px-2.5 py-1 font-mono text-xs font-bold text-gold">
                    Step {item.step}
                  </span>
                  <h3 className="font-display text-lg font-bold text-navy">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3-Tier Architecture Section */}
        <section id="tiers" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-widest text-blueink">
              Role-Based Isolation
            </div>
            <h2 className="font-display text-3xl font-bold uppercase text-navy sm:text-4xl">
              Three Dedicated Control Levels
            </h2>
            <p className="text-sm text-slate-600">
              Every user sees only the franchises, cafes, and modules they are authorized to manage.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {TIERS.map((tier) => (
              <div
                key={tier.title}
                className={`rounded-2xl border p-6 shadow-sm space-y-4 ${tier.accent}`}
              >
                <span className="inline-block rounded-full bg-navy px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-gold">
                  {tier.badge}
                </span>
                <h3 className="font-display text-xl font-bold text-navy">{tier.title}</h3>
                <ul className="space-y-2 text-xs text-slate-700">
                  {tier.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <span className="mt-0.5 font-bold text-blueink" aria-hidden="true">
                        ✓
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* CTA / Contact Strip */}
        <section
          id="contact"
          className="bg-gradient-to-r from-[#132043] via-[#1b2b57] to-[#2f5fde] text-white"
        >
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 py-12 text-center sm:px-6 md:flex-row md:text-left lg:px-8">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-display text-2xl font-bold uppercase sm:text-3xl">
                Ready to Manage Your Cafe Operations?
              </h2>
              <p className="text-xs sm:text-sm text-blue-100/85">
                Sign in with your assigned administrator or staff account, or reach out for
                onboarding support.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-xl bg-gold px-6 py-3 text-xs font-black text-navy shadow-md hover:opacity-95"
              >
                Sign In to Vishyani
              </button>
              <a
                href="mailto:support@vishyani.app"
                className="rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-xs font-bold text-white hover:bg-white/20"
              >
                support@vishyani.app
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#091124] text-blue-100/75">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
            <CaforaLogo size="sm" variant="light" onClick={scrollToTop} ariaLabel="Back to top" />

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold">
              {NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="hover:text-gold transition-colors">
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={onSignIn}
                className="hover:text-gold transition-colors"
              >
                Portal Login
              </button>
              <a href="mailto:support@vishyani.app" className="hover:text-gold transition-colors">
                support@vishyani.app
              </a>
            </div>
          </div>

          <div className="mt-6 border-t border-white/10 pt-4 text-center text-[11px] text-blue-200/55">
            © {new Date().getFullYear()} Vishyani Hospitality SaaS. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
